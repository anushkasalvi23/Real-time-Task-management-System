import Groq from "groq-sdk"

const GROQ_MODEL = process.env.GROQ_TASK_MODEL || "llama-3.3-70b-versatile"

export interface TaskDetectionResult {
  isTask: boolean
  title: string
  description: string
  dueDate: string | null
  priority: "low" | "medium" | "high" | "urgent"
  confidence: number
  reasoning: string
}

const TASK_SYSTEM = `You are a task extractor. Given a chat message, decide if it describes a task or todo the user wants to track.
Respond with a single JSON object (no markdown, no code block) with exactly these keys:
- isTask (boolean): true only if the message clearly describes a concrete actionable task.
- title (string): short task title, or empty string if not a task.
- description (string): longer description or empty.
- dueDate (string or null): ISO 8601 date-time in UTC, always end with Z (e.g. "2025-01-29T15:00:00Z"). If user says "tomorrow 3pm" assume a typical timezone (e.g. India UTC+5:30 or US Eastern) and convert to UTC. Date-only like "2025-01-29" is fine as "2025-01-29T12:00:00Z". Otherwise null.
- priority (string): one of "low" | "medium" | "high" | "urgent".
- confidence (number): 0 to 1.
- reasoning (string): one brief sentence.`

export async function detectTask(content: string): Promise<TaskDetectionResult> {
  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) {
    console.warn("[Task Detection] GROQ_API_KEY not set, using keyword fallback")
    return keywordFallback(content)
  }

  try {
    const groq = new Groq({ apiKey })
    const completion = await groq.chat.completions.create({
      model: GROQ_MODEL,
      messages: [
        { role: "system", content: TASK_SYSTEM },
        { role: "user", content: content.trim() },
      ],
      max_tokens: 512,
      temperature: 0.2,
    })

    const raw = completion.choices?.[0]?.message?.content?.trim()
    if (!raw) return keywordFallback(content)

    // Strip markdown code blocks if present (e.g. ```json ... ```)
    let text = raw
    const codeBlock = raw.match(/```(?:json)?\s*([\s\S]*?)```/)
    if (codeBlock) text = codeBlock[1].trim()
    if (!text) text = raw

    let parsed: TaskDetectionResult
    try {
      parsed = JSON.parse(text) as TaskDetectionResult
    } catch {
      console.warn("[Task Detection] Invalid JSON from model, using keyword fallback")
      return keywordFallback(content)
    }

    const priority = ["low", "medium", "high", "urgent"].includes(parsed.priority)
      ? parsed.priority
      : "medium"
    const confidence = Math.max(0, Math.min(1, Number(parsed.confidence) || 0.5))

    return {
      isTask: Boolean(parsed.isTask),
      title: String(parsed.title ?? "").trim(),
      description: String(parsed.description ?? "").trim(),
      dueDate: parsed.dueDate ? String(parsed.dueDate).trim() || null : null,
      priority,
      confidence,
      reasoning: String(parsed.reasoning ?? "").trim(),
    }
  } catch (err) {
    console.error("[Task Detection] Groq API error:", err)
    return keywordFallback(content)
  }
}

function keywordFallback(content: string): TaskDetectionResult {
  const lower = content.toLowerCase().trim()
  const taskKeywords = [
    "todo", "task", "remind", "due", "deadline", "schedule", "call", "meeting",
    "submit", "finish", "send", "buy", "book", "prepare", "review", "complete",
    "attend", "follow up", "check", "fix", "write", "email",
  ]
  const hasKeyword = taskKeywords.some((k) => lower.includes(k))
  // Short actionable message: treat as task so it gets stored even without AI
  const isShort = content.length <= 300
  const confidence = hasKeyword && isShort ? 0.6 : hasKeyword ? 0.4 : 0.2
  return {
    isTask: confidence >= 0.5,
    title: hasKeyword ? content.slice(0, 100).trim() : "",
    description: "",
    dueDate: null,
    priority: "medium",
    confidence,
    reasoning: hasKeyword ? "Keyword-based fallback" : "No task keywords found",
  }
}
