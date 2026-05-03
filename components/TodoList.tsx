"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { motion, AnimatePresence, LayoutGroup } from "framer-motion"
import { Check, Calendar, Loader2, Link2 } from "lucide-react"
import { supabase } from "@/utils/supabase"

const GOOGLE_CALENDAR_SCOPES = [
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.events.readonly",
  "https://www.googleapis.com/auth/meetings.space.created",
  "https://www.googleapis.com/auth/meetings.space.readonly",
].join(" ")

interface Task {
  id: string
  content: string
  priority: "low" | "medium" | "high" | "urgent"
  confidence: number
  reasoning: string
  message_id: string
  sender_id: string
  receiver_id: string
  status: "pending" | "in_progress" | "completed" | "cancelled"
  due_date?: string
  completed_at?: string
  created_at: string
  description?: string
}

interface TodoItemProps {
  task: Task
  onToggle: (id: string, newStatus: string) => void
  index: number
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      duration: 0.3,
      staggerChildren: 0.05,
    },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 20, scale: 0.95 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: "spring",
      stiffness: 500,
      damping: 30,
    },
  },
  exit: {
    opacity: 0,
    scale: 0.95,
    y: -20,
    transition: { duration: 0.2 },
  },
}

const CALENDAR_URL = "https://calendar.google.com"

const TodoItem = React.memo(function TodoItem({ task, onToggle, index }: TodoItemProps) {
  const [isUpdating, setIsUpdating] = useState(false)
  const isCompleted = task.status === "completed"

  const handleToggle = useCallback(async () => {
    setIsUpdating(true)
    try {
      await onToggle(task.id, isCompleted ? "pending" : "completed")
    } finally {
      setTimeout(() => setIsUpdating(false), 300)
    }
  }, [task.id, isCompleted, onToggle])

  return (
    <motion.div
      variants={itemVariants}
      layout
      className={`p-4 rounded-xl border transition-all flex flex-col gap-2 ${
        isCompleted ? "bg-muted/50 border-border opacity-75" : "bg-card border-border hover:shadow-md dark:hover:shadow-lg"
      }`}
      whileHover={{ y: -1 }}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04 }}
    >
      <div className="flex items-start gap-3">
        <motion.button
          onClick={handleToggle}
          disabled={isUpdating}
          className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
            isCompleted ? "bg-green-500 border-green-500 text-white" : "border-muted-foreground/30 hover:border-primary"
          }`}
          whileTap={{ scale: 0.9 }}
        >
          {isUpdating ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : isCompleted ? (
            <Check className="w-3 h-3" />
          ) : null}
        </motion.button>
        <div className="flex-1 min-w-0">
          <p
            className={`font-medium text-foreground block leading-tight ${
              isCompleted ? "line-through text-muted-foreground" : ""
            }`}
          >
            {task.content}
          </p>
          <a
            href={CALENDAR_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-primary hover:text-primary/80 hover:underline mt-2"
          >
            <Calendar className="w-3 h-3 flex-shrink-0" />
            View calendar
          </a>
        </div>
      </div>
    </motion.div>
  )
})

TodoItem.displayName = "TodoItem"

const LoadingSkeleton = () => (
  <motion.div className="space-y-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
    {[...Array(3)].map((_, i) => (
      <motion.div
        key={i}
        className="p-4 rounded-xl border border-border bg-card"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: i * 0.1 }}
      >
        <div className="flex items-center gap-3 mb-3">
          <div className="w-6 h-6 bg-muted rounded-full animate-pulse" />
          <div className="h-4 bg-muted rounded animate-pulse flex-1" />
        </div>
        <div className="flex gap-2">
          <div className="h-6 w-16 bg-muted rounded-full animate-pulse" />
          <div className="h-6 w-20 bg-muted rounded-full animate-pulse" />
        </div>
      </motion.div>
    ))}
  </motion.div>
)

const TodoList: React.FC = () => {
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [filter, setFilter] = useState<"all" | "pending" | "completed" | "overdue">("all")
  const [layout, setLayout] = useState<"list" | "grid">("list")
  const [sortBy, setSortBy] = useState("created_at")
  const [priorityFilter, setPriorityFilter] = useState("")
  const [calendarConnected, setCalendarConnected] = useState<boolean | null>(null)
  const [connectingGoogle, setConnectingGoogle] = useState(false)
  const [calendarError, setCalendarError] = useState<string | null>(null)

  // Check if current user has Google Calendar connected (so we can show "Connect" banner)
  useEffect(() => {
    if (!currentUserId) return
    let mounted = true
    const check = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        if (!mounted || !session?.access_token) {
          setCalendarConnected(false)
          return
        }
        const res = await fetch("/api/me/calendar-status", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        })
        const data = await res.json()
        if (mounted) setCalendarConnected(data.connected === true)
      } catch {
        if (mounted) setCalendarConnected(false)
      }
    }
    check()
    return () => { mounted = false }
  }, [currentUserId])

  const connectGoogleCalendar = useCallback(async () => {
    setConnectingGoogle(true)
    setCalendarError(null)
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          scopes: GOOGLE_CALENDAR_SCOPES,
          redirectTo: `${typeof window !== "undefined" ? window.location.origin : ""}/auth/callback`,
          queryParams: { access_type: "offline", prompt: "consent" },
        },
      })
      if (error) {
        const msg = error.message || ""
        if (msg.includes("not enabled") || msg.includes("Unsupported provider") || error.code === "validation_failed") {
          setCalendarError("Google sign-in is not enabled in this project. Enable it in Supabase Dashboard → Authentication → Providers → Google. See GOOGLE_CALENDAR_SETUP.md for steps.")
        } else {
          setCalendarError(msg)
        }
      }
    } catch (e) {
      console.error("Google OAuth error:", e)
      setCalendarError("Could not start Google sign-in. Try again.")
    } finally {
      setConnectingGoogle(false)
    }
  }, [])

  // Get current user
  useEffect(() => {
    const getCurrentUser = async () => {
      try {
        const {
          data: { user },
          error,
        } = await supabase.auth.getUser()
        if (error) throw error

        if (user) {
          setCurrentUserId(user.id)
        } else {
          setError("User not authenticated")
        }
      } catch (err) {
        console.error("Error getting user:", err)
        setError("Failed to get user information")
      }
    }

    getCurrentUser()
  }, [])

  // Fetch tasks for current user
  useEffect(() => {
    if (!currentUserId) return

    const fetchTasks = async () => {
      try {
        setLoading(true)
        const { data, error } = await supabase
          .from("tasks")
          .select("*")
          .eq("receiver_id", currentUserId)
          .order("created_at", { ascending: false })

        if (error) throw error
        setTasks(data || [])
      } catch (err) {
        console.error("Error fetching tasks:", err)
        setError("Failed to load tasks")
      } finally {
        setLoading(false)
      }
    }

    fetchTasks()
  }, [currentUserId])

  // Refetch tasks (so right-side list stays in sync after new tasks from chat)
  const refetchTasks = useCallback(async () => {
    if (!currentUserId) return
    try {
      const { data, error } = await supabase
        .from("tasks")
        .select("*")
        .eq("receiver_id", currentUserId)
        .order("created_at", { ascending: false })
      if (!error) setTasks(data || [])
    } catch (e) {
      console.error("Error refetching tasks:", e)
    }
  }, [currentUserId])

  // Set up real-time subscription for tasks (so new tasks show on the right immediately)
  useEffect(() => {
    if (!currentUserId) return

    // Use a unique channel name per effect run to avoid reusing an already
    // subscribed channel (which throws when attaching new postgres callbacks).
    const channelName = `tasks:${currentUserId}:${Date.now()}:${Math.random().toString(36).slice(2)}`
    const channel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tasks",
          filter: `receiver_id=eq.${currentUserId}`,
        },
        (payload: { eventType?: string; new?: Task; old?: { id: string } }) => {
          const eventType = payload.eventType
          if (eventType === "INSERT" && payload.new) {
            setTasks((prev) => {
              const exists = prev.some((t) => t.id === (payload.new as Task).id)
              return exists ? prev : [payload.new as Task, ...prev]
            })
          } else if (eventType === "UPDATE" && payload.new) {
            setTasks((prev) =>
              prev.map((t) => (t.id === (payload.new as Task).id ? (payload.new as Task) : t))
            )
          } else if (eventType === "DELETE" && payload.old) {
            setTasks((prev) => prev.filter((t) => t.id !== payload.old!.id))
          }
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") return
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") refetchTasks()
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [currentUserId, refetchTasks])

  // Refetch when window regains focus (fallback if realtime missed an insert)
  useEffect(() => {
    const onFocus = () => refetchTasks()
    window.addEventListener("focus", onFocus)
    return () => window.removeEventListener("focus", onFocus)
  }, [refetchTasks])

  const toggleTask = useCallback(async (taskId: string, newStatus: string) => {
    try {
      const updateData: { status: string; completed_at?: string | null } = { status: newStatus }

      if (newStatus === "completed") {
        updateData.completed_at = new Date().toISOString()
      } else if (newStatus === "pending") {
        updateData.completed_at = null
      }

      const { error } = await supabase.from("tasks").update(updateData).eq("id", taskId)

      if (error) throw error
    } catch (err) {
      console.error("Error updating task:", err)
      setError("Failed to update task")
    }
  }, [])

  const taskStats = useMemo(() => {
    const total = tasks.length
    const completed = tasks.filter((t) => t.status === "completed").length
    const pending = tasks.filter((t) => t.status === "pending").length
    const in_progress = tasks.filter((t) => t.status === "in_progress").length
    const overdue = tasks.filter(
      (t) => t.status !== "completed" && t.due_date && new Date(t.due_date) < new Date(),
    ).length

    return { total, completed, pending, in_progress, overdue }
  }, [tasks])

  const filteredTasks = useMemo(() => {
    let filtered = tasks
    switch (filter) {
      case "pending":
        filtered = filtered.filter((t) => t.status === "pending")
        break
      case "completed":
        filtered = filtered.filter((t) => t.status === "completed")
        break
      case "overdue":
        filtered = filtered.filter((t) => t.status !== "completed" && t.due_date && new Date(t.due_date) < new Date())
        break
      default:
        break
    }
    if (priorityFilter) {
      filtered = filtered.filter((t) => t.priority === priorityFilter)
    }
    // Sorting
    filtered = [...filtered].sort((a, b) => {
      if (sortBy === "due_date") {
        return (a.due_date || "").localeCompare(b.due_date || "")
      }
      if (sortBy === "priority") {
        const order = { urgent: 1, high: 2, medium: 3, low: 4 }
        return (order[a.priority] || 5) - (order[b.priority] || 5)
      }
      if (sortBy === "status") {
        return a.status.localeCompare(b.status)
      }
      // Default: created_at (descending)
      return (b.created_at || "").localeCompare(a.created_at || "")
    })
    return filtered
  }, [tasks, filter, sortBy, priorityFilter])

  if (loading) {
    return (
      <motion.div className="flex flex-col h-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <div className="p-6 border-b border-border">
          <div className="flex items-center justify-between mb-4">
            <div className="h-6 w-24 bg-muted rounded animate-pulse" />
            <div className="flex items-center space-x-2">
              <div className="w-2 h-2 bg-muted rounded-full animate-pulse" />
              <div className="h-4 w-8 bg-muted rounded animate-pulse" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-muted p-3 rounded-lg">
              <div className="h-3 w-16 bg-muted-foreground/20 rounded animate-pulse mb-2" />
              <div className="h-6 w-8 bg-muted-foreground/20 rounded animate-pulse" />
            </div>
            <div className="bg-muted p-3 rounded-lg">
              <div className="h-3 w-12 bg-muted-foreground/20 rounded animate-pulse mb-2" />
              <div className="h-6 w-8 bg-muted-foreground/20 rounded animate-pulse" />
            </div>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          <LoadingSkeleton />
        </div>
      </motion.div>
    )
  }

  if (error) {
    return (
      <motion.div
        className="flex flex-col h-full items-center justify-center"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
      >
        <motion.div className="text-destructive text-center" initial={{ y: 20 }} animate={{ y: 0 }}>
          <AlertTriangle className="w-12 h-12 mx-auto mb-4" />
          <p className="mb-4 font-medium">⚠️ {error}</p>
          <motion.button
            onClick={() => window.location.reload()}
            className="text-primary hover:text-primary/80 font-medium"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            Retry
          </motion.button>
        </motion.div>
      </motion.div>
    )
  }

  return (
    <motion.div className="flex flex-col h-full min-h-0 bg-card" variants={containerVariants} animate="visible">
      {/* Header */}
      <motion.div className="p-6 border-b border-border" variants={itemVariants}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-foreground">My Tasks</h2>
          <div className="flex items-center space-x-2">
            <motion.div
              className="w-2 h-2 bg-green-500 rounded-full"
              animate={{ scale: [1, 1.2, 1] }}
              transition={{ duration: 2, repeat: Number.POSITIVE_INFINITY }}
            />
            <span className="text-xs text-green-600 dark:text-green-400 font-medium">LIVE</span>
          </div>
        </div>

        {/* Connect Google Calendar — tasks from messages are added to YOUR calendar only if connected */}
        {calendarConnected === false && (
          <motion.div
            className="mb-4 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <p className="text-xs text-amber-800 dark:text-amber-200 mb-2">
              To add new tasks to your Google Calendar, connect your account below.
            </p>
            <button
              type="button"
              onClick={connectGoogleCalendar}
              disabled={connectingGoogle}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-200 dark:bg-amber-800 text-amber-900 dark:text-amber-100 text-xs font-medium hover:bg-amber-300 dark:hover:bg-amber-700 transition-colors disabled:opacity-50"
            >
              {connectingGoogle ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Link2 className="w-3.5 h-3.5" />
              )}
              {connectingGoogle ? "Redirecting…" : "Connect Google Calendar"}
            </button>
            {calendarError && (
              <p className="text-xs text-red-600 dark:text-red-400 mt-2 whitespace-pre-line">{calendarError}</p>
            )}
          </motion.div>
        )}

        {/* Adjustable Controls */}
        <div className="flex flex-wrap gap-2 items-center mt-2 mb-4">
          {/* Layout Toggle */}
          <button
            className={`px-2 py-1 rounded border text-xs transition-colors ${
              layout === "list"
                ? "bg-primary/10 border-primary/30 text-primary"
                : "border-border text-muted-foreground hover:text-foreground"
            }`}
            onClick={() => setLayout("list")}
          >
            List
          </button>
          <button
            className={`px-2 py-1 rounded border text-xs transition-colors ${
              layout === "grid"
                ? "bg-primary/10 border-primary/30 text-primary"
                : "border-border text-muted-foreground hover:text-foreground"
            }`}
            onClick={() => setLayout("grid")}
          >
            Grid
          </button>

          {/* Sort */}
          <select
            className="ml-2 px-2 py-1 border border-border rounded text-xs bg-background text-foreground"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="created_at">Sort by Created</option>
            <option value="due_date">Sort by Due Date</option>
            <option value="priority">Sort by Priority</option>
            <option value="status">Sort by Status</option>
          </select>

          {/* Priority Filter */}
          <select
            className="ml-2 px-2 py-1 border border-border rounded text-xs bg-background text-foreground"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
          >
            <option value="">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          <motion.div className="bg-blue-50 dark:bg-blue-950/30 p-3 rounded-lg" whileHover={{ scale: 1.02 }}>
            <p className="text-xs text-blue-600 dark:text-blue-400 font-medium">COMPLETED</p>
            <motion.p
              className="text-lg font-bold text-blue-700 dark:text-blue-300"
              key={taskStats.completed}
              initial={{ scale: 1.2 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 500, damping: 30 }}
            >
              {taskStats.completed}
            </motion.p>
          </motion.div>
          <motion.div className="bg-orange-50 dark:bg-orange-950/30 p-3 rounded-lg" whileHover={{ scale: 1.02 }}>
            <p className="text-xs text-orange-600 dark:text-orange-400 font-medium">PENDING</p>
            <motion.p
              className="text-lg font-bold text-orange-700 dark:text-orange-300"
              key={taskStats.pending}
              initial={{ scale: 1.2 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 500, damping: 30 }}
            >
              {taskStats.pending}
            </motion.p>
          </motion.div>
        </div>

        <AnimatePresence>
          {taskStats.overdue > 0 && (
            <motion.div
              className="bg-red-50 dark:bg-red-950/30 p-3 rounded-lg border border-red-200 dark:border-red-800"
              initial={{ opacity: 0, height: 0, marginTop: 0 }}
              animate={{ opacity: 1, height: "auto", marginTop: 12 }}
              exit={{ opacity: 0, height: 0, marginTop: 0 }}
              transition={{ duration: 0.3 }}
            >
              <p className="text-xs text-red-600 dark:text-red-400 font-medium flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                OVERDUE TASKS
              </p>
              <motion.p
                className="text-lg font-bold text-red-700 dark:text-red-300"
                key={taskStats.overdue}
                initial={{ scale: 1.2 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 500, damping: 30 }}
              >
                {taskStats.overdue}
              </motion.p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Filter Tabs */}
        <div className="flex space-x-1 bg-muted p-1 rounded-lg mt-4">
          {["all", "pending", "completed", "overdue"].map((filterType) => (
            <motion.button
              key={filterType}
              onClick={() => setFilter(filterType as any)}
              className={`flex-1 py-2 px-3 rounded-md text-xs font-medium transition-colors ${
                filter === filterType
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              {filterType.charAt(0).toUpperCase() + filterType.slice(1)}
            </motion.button>
          ))}
        </div>
      </motion.div>

      {/* Task List */}
      <div className="flex-1 overflow-y-auto">
        <AnimatePresence mode="wait">
          {filteredTasks.length === 0 ? (
            <motion.div
              className="text-center py-12 px-4"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              <motion.div
                animate={{
                  scale: [1, 1.1, 1],
                  rotate: [0, 5, -5, 0],
                }}
                transition={{
                  duration: 4,
                  repeat: Number.POSITIVE_INFINITY,
                  ease: "easeInOut",
                }}
              >
                <Calendar className="w-16 h-16 text-muted-foreground/50 mx-auto mb-4" />
              </motion.div>
              <p className="text-muted-foreground text-lg font-medium">
                {filter === "all" ? "No tasks assigned yet" : `No ${filter} tasks`}
              </p>
              <p className="text-muted-foreground/70 text-sm mt-1">
                {filter === "all"
                  ? "Tasks extracted from your messages will appear here"
                  : `Switch to "all" to see other tasks`}
              </p>
            </motion.div>
          ) : (
            <LayoutGroup>
              <motion.div
                className={layout === "grid" ? "p-4 grid grid-cols-1 sm:grid-cols-2 gap-4" : "p-4 space-y-3"}
                variants={containerVariants}
                initial="hidden"
                animate="visible"
              >
                <AnimatePresence mode="popLayout">
                  {filteredTasks.map((task, index) => (
                    <TodoItem key={task.id} task={task} onToggle={toggleTask} index={index} />
                  ))}
                </AnimatePresence>
              </motion.div>
            </LayoutGroup>
          )}
        </AnimatePresence>
      </div>

      {/* Footer */}
      <AnimatePresence>
        {tasks.length > 0 && (
          <motion.div
            className="p-4 border-t border-border bg-muted/30"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
          >
            <div className="text-center">
              <motion.p className="text-sm text-muted-foreground" key={`${taskStats.completed}-${taskStats.total}`}>
                {taskStats.completed} of {taskStats.total} tasks completed
              </motion.p>
              <div className="w-full bg-muted rounded-full h-2 mt-2 overflow-hidden">
                <motion.div
                  className="bg-gradient-to-r from-primary to-primary/80 h-2 rounded-full"
                  initial={{ width: 0 }}
                  animate={{
                    width: `${taskStats.total > 0 ? (taskStats.completed / taskStats.total) * 100 : 0}%`,
                  }}
                  transition={{ duration: 0.5, ease: "easeOut" }}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

export default TodoList
