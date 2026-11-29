'use client'

import { useCallback, useEffect, useState } from 'react'
import type { Student } from '@/lib/aics/types'
import type { Course, Session } from '@/lib/schedule'

// ============================================================
//  useStudentData — fetches the logged-in student's data from
//  the MongoDB-backed API (/api/student).
// ============================================================

interface StudentDataState {
  username: string
  retryKey: number
  student: Student | null
  courses: Course[]
  sessions: Session[]
  error: string | null
}

const EMPTY_COURSES: Course[] = []
const EMPTY_SESSIONS: Session[] = []

export function useStudentData(username: string | null, retryKey = 0) {
  const [state, setState] = useState<StudentDataState | null>(null)
  const current = state?.username === username && state.retryKey === retryKey ? state : null

  const patchStudent = useCallback((patch: Partial<Student>) => {
    setState((previous) => previous?.student
      ? { ...previous, student: { ...previous.student, ...patch } }
      : previous)
  }, [])

  useEffect(() => {
    if (!username) return
    const controller = new AbortController()
    const load = async () => {
      try {
        const response = await fetch(`/api/student?username=${encodeURIComponent(username)}`, { signal: controller.signal })
        const data = await response.json()
        if (controller.signal.aborted) return
        if (!response.ok) throw new Error(data.error || 'Failed to fetch student data')
        setState({ username, retryKey, student: data.student, courses: data.courses, sessions: data.sessions, error: null })
      } catch (error) {
        if (controller.signal.aborted) return
        setState({
          username, retryKey, student: null, courses: EMPTY_COURSES, sessions: EMPTY_SESSIONS,
          error: error instanceof Error ? error.message : 'An error occurred',
        })
      }
    }
    void load()
    return () => controller.abort()
  }, [username, retryKey])

  return {
    student: current?.student ?? null,
    courses: current?.courses ?? EMPTY_COURSES,
    sessions: current?.sessions ?? EMPTY_SESSIONS,
    loading: Boolean(username && !current),
    error: current?.error ?? null,
    patchStudent,
  }
}

// ============================================================
//  useAuth — Phase 6: identity comes from the server session
//  (httpOnly cookie set by /api/auth/login), NOT localStorage.
//
//  On mount the hook calls GET /api/auth/session: a 401 means
//  signed-out. Editing any client-side flag grants nothing —
//  every API route and /portal page re-verifies the cookie
//  server-side (proxy + getSession). URLs stay display-only.
// ============================================================

interface AuthState {
  username: string | null
  branch: string | null
  role: string | null
}

export async function requestPortalSignOut(send: typeof fetch = fetch) {
  const response = await send('/api/auth/logout', { method: 'POST' })
  if (response.status === 401) return // The session already ended.
  if (!response.ok || !(await response.json()).ok) {
    throw new Error('The server could not confirm sign-out.')
  }
}

export function useAuth(hasSessionCookie: boolean) {
  const [auth, setAuth] = useState<AuthState>({ username: null, branch: null, role: null })
  // The server can render the login form immediately when there is no cookie.
  const [loading, setLoading] = useState(hasSessionCookie)

  useEffect(() => {
    if (!hasSessionCookie) return
    let cancelled = false
    async function checkSession() {
      try {
        const res = await fetch('/api/auth/session')
        if (!cancelled && res.ok) {
          const data = await res.json()
          if (data.ok) {
            setAuth({ username: data.username, branch: data.branch, role: data.role || 'student' })
          }
        }
      } catch {
        // Network failure reads as signed-out; the login view explains.
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    checkSession()
    return () => {
      cancelled = true
    }
  }, [hasSessionCookie])

  const login = useCallback(
    async (
      user: string,
      pass: string,
      remember = false
    ): Promise<{ ok: boolean; error?: string; branch?: string; username?: string; role?: string }> => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: user, password: pass, rememberMe: remember }),
        })
        const data = await res.json()
        if (!data.ok) {
          return { ok: false, error: data.error }
        }
        // Session cookie was set by the server (httpOnly). State here is display-only.
        setAuth({ username: data.username, branch: data.branch, role: data.role || 'student' })
        return { ok: true, branch: data.branch, username: data.username, role: data.role || 'student' }
      } catch {
        return { ok: false, error: 'Network error. Please try again.' }
      }
    },
    []
  )

  // Dev-only one-click login. No credentials in the client bundle —
  // the server issues the demo session (POST /api/auth/demo, 404 in prod).
  const loginDemo = useCallback(async (): Promise<{ ok: boolean; error?: string; branch?: string; username?: string; role?: string }> => {
    try {
      const res = await fetch('/api/auth/demo', { method: 'POST' })
      const data = await res.json()
      if (!data.ok) {
        return { ok: false, error: data.error }
      }
      setAuth({ username: data.username, branch: data.branch, role: data.role || 'student' })
      return { ok: true, branch: data.branch, username: data.username, role: data.role || 'student' }
    } catch {
      return { ok: false, error: 'Network error. Please try again.' }
    }
  }, [])

  const logout = useCallback(async () => {
    await requestPortalSignOut()
    setAuth({ username: null, branch: null, role: null })
  }, [])

  return { username: auth.username, branch: auth.branch, role: auth.role, loading, login, loginDemo, logout }
}
