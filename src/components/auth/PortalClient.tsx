'use client'

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import { usePortalRoute, type PortalRole } from '@/lib/aics/use-portal-route'
import { usePortalPageTitle } from '@/lib/aics/page-titles'
import { useAuth, useStudentData } from '@/lib/aics/use-student-data'
import { LoginView } from '@/components/auth/LoginView'
import { PostLoginTransition } from '@/components/auth/post-login/PostLoginTransition'
import { AssembleRevealProvider } from '@/components/portal/assemble-entrance'
import { PortalLoadingStatus } from '@/components/portal/PortalLoadingStatus'
import type { FacultyRoster } from '@/components/portal/PortalWorkspace'

const PortalWorkspace = lazy(() => import('@/components/portal/PortalWorkspace'))

/**
 * AICS Portal — root page (also rendered by the catch-all route
 * at src/app/portal/[...slug]/page.tsx).
 *
 * URL structure:
 *   /portal/login                                    → LoginView
 *   /portal/{branch}/student/{username}              → StudentDashboard
 *   /portal/{branch}/student/{username}/profile      → StudentProfile
 *   /portal/{branch}/student/{username}/academics    → AcademicsPage
 *   /portal/{branch}/student/{username}/events       → EventsPage
 *   /portal/{branch}/student/{username}/professors   → ProfessorsPage
 *   /portal/{branch}/student/{username}/enrollment    → EnrollmentPage
 *   /portal/{branch}/faculty/{username}                   → FacultyDashboard
 *   /portal/{branch}/faculty/{username}/my-students       → FacultyStudentsPage
 *   /portal/{branch}/faculty/{username}/grade-encoding    → FacultyGradeEncodingPage
 *   /portal/{branch}/faculty/{username}/previous-records  → FacultyPreviousRecordsPage
 *   /portal/{branch}/faculty/{username}/announcements     → FacultyAnnouncementsPage
 *   /portal/{branch}/faculty/{username}/schedule          → FacultySchedulePage
 *   /portal/{branch}/faculty/{username}/tasks             → FacultyTasksPage
 *   /portal/{branch}/admin/{username}                     → AdminReleasePage
 *
 * Auth rules:
 *   - Unauthenticated + protected route → redirect to /portal/login
 *   - Authenticated + /portal/login → redirect to dashboard
 *   - Root / → redirect to /portal/login (or dashboard if authed)
 *   - Session lives in a server httpOnly cookie; the client holds no
 *     auth flags (Phase 6). URLs are display-only.
 */
export default function PortalClient({ hasSessionCookie }: { hasSessionCookie: boolean }) {
  const { route, navigate } = usePortalRoute()
  const { username, branch, role, loading: authLoading, login, loginDemo, logout } = useAuth(hasSessionCookie)

  // Browser tab title follows the current route (client-side nav,
  // refreshes, direct URLs, logout). Enabled once auth resolves so
  // logged-out users keep the SSR "Login | AICS Portal" default.
  usePortalPageTitle(!authLoading && !!username)

  const [redirecting, setRedirecting] = useState(false)
  const [onboardingReady, setOnboardingReady] = useState(true)
  const [workspaceReady, setWorkspaceReady] = useState(false)
  const handleWorkspaceReady = useCallback(() => setWorkspaceReady(true), [])
  const [redirectBranch, setRedirectBranch] = useState<string>('')
  const [redirectRole, setRedirectRole] = useState<string>('')

  // Post-login transition — the production two-stage flow. The
  // portal mounts underneath the overlay, so its initial data fetch
  // starts the moment login succeeds; the overlay's redirect stage
  // holds its final step until that data actually lands, then the
  // REAL portal chrome itself assembles into place (see portal/
  // assemble-entrance.tsx) while the redirect overlay exits — no
  // mock surface, no second skeleton phase, and the components the
  // user lands on are the ones that animated in.

  // Workspace-assembly reveal. Flips true the moment the two-stage
  // transition starts its assembly stage — the same commit the
  // redirect overlay begins its exit fade — so the real portal's
  // chrome animates into place underneath (see portal/
  // assemble-entrance.tsx). Reset on every sign-in attempt.
  const [assembleReveal, setAssembleReveal] = useState(false)
  const handleAssembleStart = useCallback(() => setAssembleReveal(true), [])

  // Portal initial data — owned here (lifted out of StudentDataWrapper)
  // so the post-login transition can gate its stages on the fetch's
  // real readiness, while every path renders the wrapper from the same
  // single fetch (no duplicates). The fetch starts as soon as login
  // succeeds, so the workspace prepares underneath the overlay.
  // Bumping retryKey re-runs the fetch (error-state Retry).
  const [retryKey, setRetryKey] = useState(0)
  const {
    student,
    courses,
    sessions,
    loading: studentLoading,
    error: studentError,
    patchStudent,
  } = useStudentData(username, retryKey)

  // Faculty roster — lifted for the same reason as the student data.
  // The faculty landing view gates on it (FacultyDashboard renders a
  // full-page skeleton until the roster lands), so the overlay's
  // readiness must include it for faculty logins; without this the
  // overlay could exit while the landing surface was still a skeleton
  // and the real chrome only mounted afterwards — the first-login
  // skeleton flash (cold /api/faculty lagging /api/student; warm
  // re-logins landed both long before the overlay floor and hid it).
  // Same single request as before — it moved here out of the wrapper's
  // fetchAll bundle, nothing is fetched twice.
  const [facultyData, setFacultyData] = useState<FacultyRoster>(null)
  const [facultyLoading, setFacultyLoading] = useState(true)

  useEffect(() => {
    if (!username || role !== 'faculty') return
    const controller = new AbortController()
    async function fetchFaculty() {
      try {
        setFacultyLoading(true)
        const res = await fetch(`/api/faculty?username=${encodeURIComponent(username!)}`, { signal: controller.signal })
        const data = await res.json()
        // A failed roster load leaves the faculty view to show its empty state.
        if (!controller.signal.aborted && data.ok) {
          setFacultyData({ faculty: data.faculty, subjects: data.subjects, students: data.students })
        }
      } catch {
        // Network failure reads as "no roster" — non-fatal, matching
        // how the wrapper's bundle treated it.
      } finally {
        if (!controller.signal.aborted) setFacultyLoading(false)
      }
    }
    fetchFaculty()
    return () => {
      controller.abort()
    }
  }, [username, role])

  // Silent roster refresh for views that mutate it (grade encoding).
  // Deliberately does not touch facultyLoading — flipping it would
  // swap the live page for a skeleton mid-action.
  const refreshFacultyData = useCallback(async () => {
    if (!username) return
    try {
      const res = await fetch(`/api/faculty?username=${encodeURIComponent(username)}`)
      const data = await res.json()
      if (data.ok) {
        setFacultyData({ faculty: data.faculty, subjects: data.subjects, students: data.students })
      }
    } catch {}
  }, [username])

  // Coherent-loading guard: the frame where `username` just flipped
  // but the fetch effect has not run yet still carries stale
  // loading:false/student:null, which would flash the error card for
  // one paint. While authenticated with neither data nor error, the
  // honest interim state is loading — what the wrapper's skeleton
  // renders.
  const portalLoading = studentLoading || (!!username && !student && !studentError)
  // Real readiness of the initial data — the post-login overlay's
  // stage gate. True only once the fetch has landed a student record
  // and, for faculty logins, the roster the faculty landing view
  // renders from has settled — so the assembly always animates the
  // real chrome, never the landing view's skeleton.
  const portalReady =
    workspaceReady &&
    !studentLoading &&
    !studentError &&
    !!student &&
    (role !== 'faculty' || !facultyLoading)

  // --- Route guards ---
  useEffect(() => {
    if (authLoading) return

    const isLoginRoute = route.view === 'login'
    const isProtectedRoute = !isLoginRoute

    // Unauthenticated user trying to access a protected route → login
    if (!username && isProtectedRoute) {
      navigate({ view: 'login' })
      return
    }

    // Authenticated user on the login page → redirect to dashboard
    if (username && branch && isLoginRoute) {
      navigate({ view: 'dashboard', branch, username, role: (role || 'student') as PortalRole })
      return
    }
  }, [authLoading, username, branch, role, route.view, navigate])

  const handleLogin = useCallback(
    async (
      user: string,
      pass: string,
      remember: boolean
    ): Promise<{ ok: boolean; error?: string }> => {
      const result = await login(user, pass, remember)
      if (result.ok && result.branch) {
        setRedirectBranch(result.branch)
        setRedirectRole(result.role || 'student')
        setAssembleReveal(false)
        setRedirecting(true)
        setOnboardingReady(false)
      }
      return result
    },
    [login]
  )

  // Dev-only demo login (server-issued session, no bundle credentials).
  const handleDemoLogin = useCallback(
    async (): Promise<{ ok: boolean; error?: string }> => {
      const result = await loginDemo()
      if (result.ok && result.branch) {
        setRedirectBranch(result.branch)
        setRedirectRole(result.role || 'student')
        setAssembleReveal(false)
        setRedirecting(true)
        setOnboardingReady(false)
      }
      return result
    },
    [loginDemo]
  )

  const handleRedirectComplete = useCallback(() => {
    setRedirecting(false)
    if (redirectBranch && username) {
      navigate({ view: 'dashboard', branch: redirectBranch, username, role: (redirectRole || 'student') as PortalRole })
    }
  }, [redirectBranch, redirectRole, username, navigate])

  const signOutInFlight = useRef(false)
  const handleLogout = useCallback(async () => {
    if (signOutInFlight.current) return
    signOutInFlight.current = true
    try {
      await logout()
    } catch {
      toast.error('Could not confirm sign-out. Check your connection and try again.')
      return
    } finally {
      signOutInFlight.current = false
    }
    // Clear the lifted roster with the session, in the same commit —
    // a later sign-in (same or different user) re-arms the readiness
    // gate on its own fresh fetch and can never render a stale roster.
    setFacultyData(null)
    setFacultyLoading(true)
    setRetryKey((key) => key + 1)
    setWorkspaceReady(false)
    navigate({ view: 'login' })
    toast.info('You have been signed out.')
  }, [logout, navigate])

  // Still resolving auth state (SSR → client hydration)
  if (authLoading) return <PortalLoadingStatus />

  // Not authenticated → show login (regardless of URL)
  if (!username) {
    return (
      <LoginView onLogin={handleLogin} onDemoLogin={handleDemoLogin} />
    )
  }

  // Authenticated: portal content with the post-login overlay layered
  // on top during the transition. The wrapper keeps a stable tree
  // position whether the overlay is playing or not, so completing the
  // transition never remounts (or refetches) the portal; it renders
  // from the single lifted fetch above. The overlay receives that
  // fetch's real readiness: slow loads extend its redirect stage's
  // spinner honestly, failures skip the assembly and reveal the
  // existing error card, and fast loads finish at the sequence's
  // natural length. While still on the login view — the guard
  // redirects within a frame — nothing renders underneath the opaque
  // overlay, so the login form never flashes.
  //
  // The AssembleRevealProvider is ALWAYS mounted around the wrapper —
  // mounting it conditionally would remount the wrapper and refetch
  // everything. Its value activates only while the post-login window
  // is open, and deactivation returns the chrome to the standard
  // entrance without re-animating (identical resting targets).
  return (
    <>
      {route.view === 'login' ? null : (
        <AssembleRevealProvider
          revealing={redirecting ? assembleReveal : null}
        >
          <Suspense fallback={<PortalLoadingStatus />}>
            <PortalWorkspace
              key={`${branch}:${username}`}
              onboardingEnabled={portalReady && !redirecting && onboardingReady && role === 'student'}
              onReady={handleWorkspaceReady}
              username={username}
              sessionRole={role}
              route={route}
              navigate={navigate}
              onLogout={handleLogout}
              student={student}
              courses={courses}
              sessions={sessions}
              studentLoading={portalLoading}
              studentError={studentError}
              patchStudent={patchStudent}
              onRetryStudent={() => setRetryKey((k) => k + 1)}
              facultyData={facultyData}
              facultyLoading={facultyLoading}
              onRefreshFaculty={refreshFacultyData}
            />
          </Suspense>
        </AssembleRevealProvider>
      )}
      <AnimatePresence onExitComplete={() => setOnboardingReady(true)}>
        {redirecting ? (
          <PostLoginTransition
            key="post-login-overlay"
            branch={redirectBranch}
            onComplete={handleRedirectComplete}
            readiness={{ ready: portalReady, error: !!studentError }}
            onAssembleStart={handleAssembleStart}
          />
        ) : null}
      </AnimatePresence>
    </>
  )
}
