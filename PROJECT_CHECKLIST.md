# Project Readiness Checklist

## ✅ Completed Checks

### 1. Dependencies
- ✅ `groq-sdk` is installed in package.json
- ✅ `cohere-ai` is installed (for embeddings)
- ✅ All other dependencies are present

### 2. Environment Variables
- ✅ `NEXT_PUBLIC_SUPABASE_URL` is set in `.env.local`
- ✅ `NEXT_PUBLIC_SUPABASE_ANON_KEY` is set in `.env.local`
- ✅ `SUPABASE_SERVICE_ROLE_KEY` is set in `.env.local`
- ✅ `GROQ_API_KEY` is set in `.env.local`
- ⚠️ `COHERE_API_KEY` needs to be set (currently placeholder)
- ✅ `GOOGLE_CLIENT_ID` is set in `.env.local`
- ✅ `GOOGLE_CLIENT_SECRET` is set in `.env.local`

### 3. Backend API Routes
- ✅ `/api/messages` - POST route implemented
- ✅ `/api/tasks` - GET, POST, PATCH routes implemented
- ✅ `/api/calendar/events` - GET, POST routes implemented

### 4. Frontend Integration
- ✅ Chat page uses `/api/messages` endpoint
- ✅ Task detection integrated
- ✅ Real-time subscriptions still work

### 5. Services
- ✅ Task detection service using Groq AI
- ✅ Calendar service for Google Calendar integration
- ✅ Server-side Supabase client utilities

### 6. Database Schema
- ✅ `calendar_events` table added to schema
- ✅ All required tables exist (messages, tasks, profiles, user_google_tokens)

## ⚠️ Action Items Before Running

### 1. Set Cohere API Key
Update `.env.local`:
```env
COHERE_API_KEY=your-actual-cohere-api-key
```

Get your key from: https://dashboard.cohere.com/

### 2. Install Dependencies
Run:
```bash
npm install
```

### 3. Verify Database Schema
Make sure you've run the `supabase_schema.sql` in your Supabase SQL editor to create:
- `calendar_events` table
- All indexes and triggers

### 4. Test the Application

#### Start the development server:
```bash
npm run dev
```

#### Test flow:
1. **Authentication**: Login/Signup should work
2. **Send Message**: Send a message like "Can you review the report by Friday?"
3. **Task Detection**: Check if task is automatically created
4. **Calendar Event**: If user has Google Calendar access, event should be created
5. **Tasks List**: Check if tasks appear in the TodoList component

## 🔍 Potential Issues to Watch For

### 1. Groq API Rate Limits
- Groq has rate limits on free tier
- If you hit limits, task detection will fall back to keyword-based detection

### 2. Cohere Embeddings
- If Cohere API key is invalid, embeddings won't be generated
- Messages will still be saved, but semantic search won't work

### 3. Google Calendar
- Calendar events only create if user has connected Google Calendar
- If tokens are expired, events won't be created (graceful failure)

### 4. Supabase Real-time
- Make sure real-time is enabled in Supabase dashboard
- Check if RLS (Row Level Security) policies allow access

## 📝 Quick Start Commands

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Start production server
npm start
```

## 🐛 Troubleshooting

### Issue: "GROQ_API_KEY is not configured"
- **Solution**: Make sure `.env.local` has `GROQ_API_KEY` set
- Restart the dev server after adding env variables

### Issue: "Missing Supabase configuration"
- **Solution**: Check that `.env.local` has all Supabase variables
- Make sure variable names match exactly

### Issue: Tasks not being created
- **Check**: Look at browser console and server logs
- **Check**: Verify Groq API key is valid
- **Check**: Check if message contains task keywords

### Issue: Calendar events not creating
- **Check**: User must have Google Calendar connected
- **Check**: Google OAuth tokens must be valid
- **Check**: `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` must be correct

## ✅ Final Checklist

Before deploying or sharing:
- [ ] All environment variables are set
- [ ] Database schema is applied
- [ ] Tested message sending
- [ ] Tested task detection
- [ ] Tested task creation
- [ ] Tested calendar event creation (if applicable)
- [ ] No console errors
- [ ] Real-time updates working
