import { NextRequest, NextResponse } from "next/server"
import { createServerClient, getAuthenticatedUser } from "@/lib/supabase-server"

/** GET /api/me/calendar-status — whether current user has Google Calendar connected */
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get("authorization")
    const user = await getAuthenticatedUser(authHeader)

    const supabase = createServerClient()
    const { data, error } = await supabase
      .from("user_google_tokens")
      .select("id, scope")
      .eq("user_id", user.id)
      .maybeSingle()

    if (error) {
      console.error("[calendar-status]", error)
      return NextResponse.json({ connected: false }, { status: 200 })
    }

    const hasCalendarScope =
      data?.scope?.includes("https://www.googleapis.com/auth/calendar") ?? false

    return NextResponse.json({ connected: !!data && hasCalendarScope })
  } catch {
    return NextResponse.json({ connected: false }, { status: 200 })
  }
}
