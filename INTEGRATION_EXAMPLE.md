# Frontend Integration Example

This document shows how to update the frontend to use the new backend API routes.

## Updating the Chat Page to Use API Routes

### Option 1: Update Existing `sendMessage` Function

Replace the current `sendMessage` function in `app/chat/page.tsx`:

```typescript
const sendMessage = useCallback(async () => {
  const messageContent = newMessage.trim()
  if (!messageContent || !selectedUser || !currentUser || sendingMessage) return

  setSendingMessage(true)
  const tempId = `temp_${Date.now()}_${Math.random()}`
  const now = new Date().toISOString()

  // Optimistic UI update
  const optimisticMessage: Message = {
    id: tempId,
    sender_id: currentUser.id,
    receiver_id: selectedUser.id,
    content: messageContent,
    created_at: now,
    is_read: false,
    is_calendar_event: false,
    is_optimistic: true,
  }

  setMessages((prev) => [...prev, optimisticMessage])
  setNewMessage("")

  try {
    // Get auth token
    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.access_token) {
      throw new Error('Not authenticated')
    }

    // Send message via API route
    const response = await fetch('/api/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        receiver_id: selectedUser.id,
        content: messageContent,
      }),
    })

    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(errorData.error || 'Failed to send message')
    }

    const result = await response.json()

    // Remove optimistic message - real-time subscription will add the real one
    setMessages((prev) => prev.filter(msg => msg.id !== tempId))

    // Show notification if task was created
    if (result.task) {
      console.log('Task detected and created:', result.task)
      // You can add a toast notification here
    }
  } catch (error) {
    console.error("Failed to send message:", error)
    // Mark optimistic message as failed
    setMessages((prev) =>
      prev.map((msg) => (msg.id === tempId ? { ...msg, failed: true, is_optimistic: false } : msg))
    )
    setNewMessage(messageContent)
  } finally {
    setSendingMessage(false)
  }
}, [newMessage, selectedUser, currentUser, sendingMessage])
```

### Option 2: Keep Direct Supabase (Current Approach)

You can keep the current direct Supabase approach and add task detection separately by calling the task detection API after sending the message:

```typescript
// After successfully sending message via Supabase
const { data: message, error } = await supabase
  .from("messages")
  .insert({...})
  .select()
  .single()

if (message && !error) {
  // Check for task in background
  const { data: { session } } = await supabase.auth.getSession()
  if (session?.access_token) {
    fetch('/api/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        receiver_id: selectedUser.id,
        content: messageContent,
      }),
    }).catch(err => console.error('Task detection failed:', err))
  }
}
```

## Creating Tasks Manually

```typescript
const createTask = async (receiverId: string, title: string, dueDate?: string) => {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) {
    throw new Error('Not authenticated')
  }

  const response = await fetch('/api/tasks', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      receiver_id: receiverId,
      title: title,
      description: 'Task description',
      due_date: dueDate,
      priority: 'medium',
    }),
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.error || 'Failed to create task')
  }

  return await response.json()
}
```

## Fetching Tasks

```typescript
const fetchTasks = async (status?: string) => {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) {
    throw new Error('Not authenticated')
  }

  const params = new URLSearchParams()
  if (status) params.append('status', status)
  params.append('assigned_to', 'me') // or 'others'

  const response = await fetch(`/api/tasks?${params.toString()}`, {
    headers: {
      'Authorization': `Bearer ${session.access_token}`,
    },
  })

  if (!response.ok) {
    throw new Error('Failed to fetch tasks')
  }

  return await response.json()
}
```

## Updating Task Status

```typescript
const updateTaskStatus = async (taskId: string, status: 'pending' | 'in_progress' | 'completed' | 'cancelled') => {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) {
    throw new Error('Not authenticated')
  }

  const response = await fetch('/api/tasks', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      taskId: taskId,
      status: status,
    }),
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.error || 'Failed to update task')
  }

  return await response.json()
}
```

## Creating Calendar Events

```typescript
const createCalendarEventForTask = async (taskId: string) => {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) {
    throw new Error('Not authenticated')
  }

  const response = await fetch('/api/calendar/events', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      task_id: taskId,
    }),
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.error || 'Failed to create calendar event')
  }

  return await response.json()
}
```

## Environment Variables

Make sure to set these environment variables in your `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://aqvcputumdyzxbpljgwa.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key  # Optional but recommended
GROQ_API_KEY=your-groq-api-key
COHERE_API_KEY=your-cohere-api-key  # Still needed for embeddings
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
```

## Notes

1. **Real-time Updates**: The existing Supabase real-time subscriptions will continue to work for messages and tasks. The API routes complement this by adding server-side processing.

2. **Task Detection**: Task detection happens automatically when using the `/api/messages` endpoint. If you keep the direct Supabase approach, you can call the API route separately for task detection.

3. **Error Handling**: Always handle errors gracefully and provide user feedback.

4. **Authentication**: All API routes require a valid Supabase JWT token in the Authorization header.
