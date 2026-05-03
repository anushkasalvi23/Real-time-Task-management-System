import { google } from "googleapis"
import type { SupabaseClient } from "@supabase/supabase-js"

const CALENDAR_SCOPES = ["https://www.googleapis.com/auth/calendar", "https://www.googleapis.com/auth/calendar.events"]

interface GoogleTokenRow {
  access_token: string
  refresh_token: string | null
  expiry_date: string | null
  scope: string
}

export interface CreateEventInput {
  summary: string
  description?: string
  start: Date
  end: Date
}

async function getAuthenticatedClient(
  supabase: SupabaseClient,
  userId: string
): Promise<{ oauth2Client: import("google-auth-library").OAuth2Client } | null> {
  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  if (!clientId || !clientSecret) {
    console.warn("[Calendar] GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET not set")
    return null
  }

  const { data: row, error } = await supabase
    .from("user_google_tokens")
    .select("access_token, refresh_token, expiry_date, scope")
    .eq("user_id", userId)
    .single()

  if (error || !row) {
    console.warn("[Calendar] No tokens for user:", userId)
    return null
  }

  const token = row as GoogleTokenRow
  const oauth2Client = new google.auth.OAuth2(
    clientId,
    clientSecret,
    process.env.GOOGLE_REDIRECT_URI || "http://localhost:3000"
  )

  const hasScope = CALENDAR_SCOPES.some((s) => (token.scope || "").includes(s))
  if (!hasScope) {
    console.warn("[Calendar] User tokens do not have calendar scope")
    return null
  }

  oauth2Client.setCredentials({
    access_token: token.access_token,
    refresh_token: token.refresh_token || undefined,
    expiry_date: token.expiry_date ? new Date(token.expiry_date).getTime() : undefined,
  })

  const expiresAt = token.expiry_date ? new Date(token.expiry_date).getTime() : 0
  if (Date.now() >= expiresAt - 60_000 && token.refresh_token) {
    try {
      const { credentials } = await oauth2Client.refreshAccessToken()
      oauth2Client.setCredentials(credentials)
      await supabase
        .from("user_google_tokens")
        .update({
          access_token: credentials.access_token!,
          expiry_date: credentials.expiry_date ? new Date(credentials.expiry_date!).toISOString() : null,
        })
        .eq("user_id", userId)
    } catch (e) {
      console.error("[Calendar] Token refresh failed:", e)
      return null
    }
  }

  return { oauth2Client }
}

export async function createCalendarEvent(
  supabase: SupabaseClient,
  userId: string,
  input: CreateEventInput
): Promise<{ calendarEventId: string } | null> {
  const auth = await getAuthenticatedClient(supabase, userId)
  if (!auth) return null

  try {
    const calendar = google.calendar({ version: "v3", auth: auth.oauth2Client })
    // Send UTC instants so the event appears at the same moment globally. Using the server's
    // timezone here would mis-interpret the instant and place the event at the wrong time.
    const startISO = input.start.toISOString()
    const endISO = input.end.toISOString()
    const { data } = await calendar.events.insert({
      calendarId: "primary",
      requestBody: {
        summary: input.summary,
        description: input.description || undefined,
        start: {
          dateTime: startISO,
          timeZone: "UTC",
        },
        end: {
          dateTime: endISO,
          timeZone: "UTC",
        },
      },
    })

    if (!data.id) return null
    return { calendarEventId: data.id }
  } catch (err) {
    console.error("[Calendar] Create event error:", err)
    return null
  }
}

export async function createAndStoreCalendarEvent(
  supabase: SupabaseClient,
  params: {
    taskId: string
    userId: string
    summary: string
    description?: string
    start: Date
    end: Date
  }
): Promise<boolean> {
  const result = await createCalendarEvent(supabase, params.userId, {
    summary: params.summary,
    description: params.description,
    start: params.start,
    end: params.end,
  })

  if (!result) return false

  const { error } = await supabase.from("calendar_events").insert({
    task_id: params.taskId,
    calendar_event_id: result.calendarEventId,
    user_id: params.userId,
  })

  if (error) {
    console.error("[Calendar] Failed to store calendar_events row:", error)
    return false
  }

  return true
}
