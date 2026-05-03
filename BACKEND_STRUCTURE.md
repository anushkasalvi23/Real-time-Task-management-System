# Backend Structure Documentation

## Overview

This document describes the backend structure for the Next.js chat application with Supabase integration, AI task detection, and Google Calendar event creation.

## Folder Structure

```
├── app/
│   └── api/
│       ├── messages/
│       │   └── route.ts          # POST: Send messages with automatic task detection
│       ├── tasks/
│       │   └── route.ts          # GET, POST, PATCH: Task CRUD operations
│       └── calendar/
│           └── events/
│               └── route.ts      # GET, POST: Calendar event management
│
├── lib/
│   ├── supabase-server.ts        # Server-side Supabase client utilities
│   └── services/
│       ├── task-detection.ts     # AI task detection using Groq
│       └── calendar-service.ts   # Google Calendar integration
│
└── supabase_schema.sql           # Database schema (updated with calendar_events table)
```

## API Routes

### 1. Messages API (`/api/messages`)

**POST `/api/messages`**
- Sends a chat message to a user
- Automatically detects if the message contains a task using AI
- Creates task and calendar event if task is detected
- Returns the created message and optional task data

**Request:**
```json
{
  "receiver_id": "uuid",
  "content": "Can you review the report by Friday?"
}
```

**Response:**
```json
{
  "message": {
    "id": "uuid",
    "sender_id": "uuid",
    "receiver_id": "uuid",
    "content": "...",
    "created_at": "2026-01-26T...",
    ...
  },
  "task": {
    "id": "uuid",
    "title": "Review report",
    "due_date": "2026-01-31T...",
    ...
  }
}
```

**Headers:**
- `Authorization: Bearer <supabase_jwt_token>`

### 2. Tasks API (`/api/tasks`)

**POST `/api/tasks`**
- Manually create a task
- Automatically creates calendar event if due date is provided

**Request:**
```json
{
  "receiver_id": "uuid",
  "title": "Complete project",
  "description": "Finish the project documentation",
  "due_date": "2026-02-01T10:00:00Z",
  "priority": "high",
  "message_id": "uuid" // optional
}
```

**GET `/api/tasks`**
- Get tasks for the authenticated user
- Query parameters:
  - `status`: Filter by status (pending, in_progress, completed, cancelled)
  - `assigned_to`: Filter by assignment (me, others)

**PATCH `/api/tasks`**
- Update a task (e.g., mark as completed)

**Request:**
```json
{
  "taskId": "uuid",
  "status": "completed"
}
```

### 3. Calendar Events API (`/api/calendar/events`)

**POST `/api/calendar/events`**
- Create a Google Calendar event for a task
- Requires task_id or (title + due_date)

**Request:**
```json
{
  "task_id": "uuid",
  // OR
  "title": "Task title",
  "description": "Task description",
  "due_date": "2026-02-01T10:00:00Z",
  "assignee_email": "user@example.com" // optional
}
```

**GET `/api/calendar/events?task_id=uuid`**
- Get calendar events linked to a task

## Services

### Task Detection Service (`lib/services/task-detection.ts`)

Uses Groq AI to analyze messages and detect tasks. Returns:
- `isTask`: Boolean indicating if message contains a task
- `title`: Extracted task title
- `description`: Full task description
- `dueDate`: Extracted due date (ISO 8601)
- `priority`: Task priority (low, medium, high, urgent)
- `confidence`: Confidence score (0-1)
- `reasoning`: Explanation of detection

### Calendar Service (`lib/services/calendar-service.ts`)

Handles Google Calendar integration:
- `createCalendarEvent()`: Creates events in Google Calendar
- `storeCalendarEvent()`: Stores calendar event references in database
- Automatically handles token refresh

## Database Schema Updates

### New Table: `calendar_events`

```sql
CREATE TABLE public.calendar_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
    calendar_event_id TEXT NOT NULL, -- Google Calendar event ID
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

## Environment Variables

Required environment variables:

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key  # Optional, for admin operations

# Groq AI (for task detection)
GROQ_API_KEY=your-groq-api-key

# Cohere AI (for embeddings - Groq doesn't provide embeddings)
COHERE_API_KEY=your-cohere-api-key

# Google OAuth (for calendar integration)
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
```

## Authentication

All API routes require authentication via Bearer token in the Authorization header:

```
Authorization: Bearer <supabase_jwt_token>
```

The token is obtained from the Supabase client on the frontend:
```typescript
const { data: { session } } = await supabase.auth.getSession()
const token = session?.access_token
```

## Usage Example

### Frontend: Sending a message with automatic task detection

```typescript
const sendMessage = async (receiverId: string, content: string) => {
  const { data: { session } } = await supabase.auth.getSession()
  const token = session?.access_token

  const response = await fetch('/api/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify({
      receiver_id: receiverId,
      content: content,
    }),
  })

  const result = await response.json()
  
  if (result.task) {
    console.log('Task detected and created:', result.task)
  }
}
```

## Error Handling

All API routes return consistent error responses:

```json
{
  "error": "Error message",
  "details": "Additional error details (optional)"
}
```

Status codes:
- `200`: Success
- `400`: Bad Request (missing/invalid parameters)
- `401`: Unauthorized (missing/invalid token)
- `403`: Forbidden (no permission)
- `404`: Not Found
- `500`: Internal Server Error

## Notes

1. **Task Detection**: The AI task detection runs automatically when sending messages. If detection fails, the message is still sent successfully.

2. **Calendar Events**: Calendar events are created automatically when:
   - A task is detected with a due date
   - A task is manually created with a due date
   - The assignee has Google Calendar access configured

3. **Token Management**: Google Calendar tokens are stored in the `user_google_tokens` table and automatically refreshed when expired.

4. **Real-time Updates**: The frontend uses Supabase real-time subscriptions to receive new messages and tasks automatically.
