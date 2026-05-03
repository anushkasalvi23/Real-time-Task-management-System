import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { createServerClient, getAuthenticatedUser } from "@/lib/supabase-server"
import { detectTask } from "@/lib/services/task-detection"
import { createAndStoreCalendarEvent } from "@/lib/services/calendar-service"

const MIN_TASK_CONFIDENCE = 0.5

function defaultDueDate(): Date {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() + 1)
  d.setUTCHours(17, 0, 0, 0)
  return d
}

/**
 * Parse due date from AI/client. Normalizes so calendar events are at the intended time.
 * - If the string has no timezone (no Z, no +00:00 etc.), we treat it as UTC by appending Z.
 *   This avoids server timezone shifting the event (e.g. "2025-01-29T15:00:00" would be 15:00
 *   server-local otherwise, so event would appear at different times depending on deploy region).
 */
function parseDueDate(value: string | null): Date {
  if (!value || !value.trim()) return defaultDueDate()
  let raw = value.trim()
  // RFC 3339 / ISO 8601: if there's no trailing Z and no ±HH:MM offset, treat as UTC
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?$/i.test(raw)) {
    raw = raw.endsWith("Z") ? raw : raw + "Z"
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    raw = raw + "T12:00:00Z"
  }
  const d = new Date(raw)
  if (isNaN(d.getTime())) return defaultDueDate()
  if (d.getTime() <= Date.now()) return defaultDueDate()
  return d
}

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get("authorization")
    const user = await getAuthenticatedUser(authHeader)
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    if (!supabaseUrl || !supabaseAnonKey || !authHeader) {
      return NextResponse.json({ error: "Server auth configuration missing" }, { status: 500 })
    }

    const body = await request.json()
    const receiverId = body.receiver_id as string
    const content = (body.content as string)?.trim()

    if (!receiverId || !content) {
      return NextResponse.json(
        { error: "receiver_id and content are required" },
        { status: 400 }
      )
    }

    // Write chat data as the authenticated user so RLS is always respected.
    // This keeps core messaging functional even when service-role env is absent.
    const userSupabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const { data: message, error: messageError } = await userSupabase
      .from("messages")
      .insert({
        sender_id: user.id,
        receiver_id: receiverId,
        content,
      })
      .select("id")
      .single()

    if (messageError) {
      console.error("[Messages] Insert error:", messageError)
      return NextResponse.json(
        { error: "Failed to save message" },
        { status: 500 }
      )
    }

    let taskPayload: { id: string; content: string } | undefined

    try {
      const detection = await detectTask(content)
      if (
        detection.isTask &&
        detection.confidence >= MIN_TASK_CONFIDENCE &&
        detection.title
      ) {
        const dueDate = parseDueDate(detection.dueDate)

        const { data: task, error: taskError } = await userSupabase
          .from("tasks")
          .insert({
            content: detection.title,
            description: detection.description || null,
            priority: detection.priority,
            due_date: dueDate.toISOString(),
            confidence: detection.confidence,
            reasoning: detection.reasoning || null,
            message_id: message.id,
            sender_id: user.id,
            receiver_id: receiverId,
            status: "pending",
          })
          .select("id, content")
          .single()

        if (taskError) {
          console.error("[Messages] Task insert error:", taskError.code, taskError.message)
        } else if (task) {
          taskPayload = { id: task.id, content: task.content }
          console.log("[Messages] Task created:", task.id, detection.title)

          const start = dueDate
          const end = new Date(start.getTime() + 60 * 60 * 1000)
          let created = false
          try {
            const adminSupabase = createServerClient()
            created = await createAndStoreCalendarEvent(adminSupabase, {
              taskId: task.id,
              userId: receiverId,
              summary: detection.title,
              description: detection.description || undefined,
              start,
              end,
            })
          } catch (calendarClientErr) {
            // Keep message/task flow healthy even if service role key is not configured
            console.warn("[Messages] Calendar client unavailable:", calendarClientErr)
          }
          if (created) {
            console.log("[Messages] Calendar event created for task:", task.id)
          } else {
            console.log("[Messages] Calendar event skipped (receiver has no Google Calendar connected)")
          }
        }
      }
    } catch (taskOrCalErr) {
      // Message already saved; don't fail the request if task/calendar fails
      console.error("[Messages] Task/calendar flow error:", taskOrCalErr)
    }

    return NextResponse.json({
      message_id: message.id,
      ...(taskPayload && { task: taskPayload }),
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unauthorized"
    const status = message === "Invalid or expired token" || message === "No authorization header provided" ? 401 : 500
    return NextResponse.json({ error: message }, { status })
  }
}
