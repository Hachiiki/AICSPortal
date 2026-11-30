'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { AlertTriangle, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { OnboardingDevMount } from '@/components/onboarding/OnboardingDevMount'
import { StudentOnboardingProvider } from '@/components/onboarding/StudentOnboarding'
import { StudentDashboard } from '@/components/portal/StudentDashboard'
import { PortalShell } from '@/components/portal/PortalShell'
import { FacultyDashboard } from '@/components/faculty/FacultyDashboard'
import { AdminDashboardPage } from '@/components/admin/AdminDashboardPage'
import { PortalSkeleton } from '@/components/portal/Skeleton'
import type { PortalRoute } from '@/lib/aics/use-portal-route'
import type { Student, View } from '@/lib/aics/types'
import type { Course, Session } from '@/lib/schedule'
import type { Task } from '@/lib/aics/tasks'
import type { PortalEvent, EventCategory } from '@/lib/aics/events'
import type { Professor } from '@/lib/aics/professors'
import type { Enrollment } from '@/lib/aics/enrollment'
import type { Announcement } from '@/lib/aics/announcements'
import type { Notification as NotificationItem, NotificationInbox, SentHistoryPage } from '@/lib/aics/notifications'
import type { FacultyMember, FacultyStudent } from '@/lib/aics/faculty'

const NotificationsPage = dynamic(() => import('@/components/portal/NotificationsPage').then((module) => module.NotificationsPage), {
  loading: () => (
    <div role="status" className="m-4 rounded-xl bg-slate-100 p-5 dark:bg-slate-800">
      <span className="sr-only">Loading notifications</span>
      <div aria-hidden="true" className="h-24 motion-safe:animate-pulse" />
    </div>
  ),
})

const FacultyStudentsPage = dynamic(() => import('@/components/faculty/FacultyStudentsPage').then((module) => module.FacultyStudentsPage), {
  loading: () => <PortalSkeleton view="dashboard" />,
})

const FacultyGradeEncodingPage = dynamic(() => import('@/components/faculty/FacultyGradeEncodingPage').then((module) => module.FacultyGradeEncodingPage), {
  loading: () => <PortalSkeleton view="dashboard" />,
})

const FacultyPreviousRecordsPage = dynamic(() => import('@/components/faculty/FacultyPreviousRecordsPage').then((module) => module.FacultyPreviousRecordsPage), {
  loading: () => <PortalSkeleton view="dashboard" />,
})

const FacultyAnnouncementsPage = dynamic(() => import('@/components/faculty/FacultyAnnouncementsPage').then((module) => module.FacultyAnnouncementsPage), {
  loading: () => <PortalSkeleton view="dashboard" />,
})

const FacultySchedulePage = dynamic(() => import('@/components/faculty/FacultySchedulePage').then((module) => module.FacultySchedulePage), {
  loading: () => <PortalSkeleton view="dashboard" />,
})

const FacultyTasksPage = dynamic(() => import('@/components/faculty/FacultyTasksPage').then((module) => module.FacultyTasksPage), {
  loading: () => <PortalSkeleton view="dashboard" />,
})

const AdminReleasePage = dynamic(() => import('@/components/admin/AdminReleasePage').then((module) => module.AdminReleasePage), {
  loading: () => <PortalSkeleton view="dashboard" />,
})

const AdminEventsPage = dynamic(() => import('@/components/admin/AdminEventsPage').then((module) => module.AdminEventsPage), {
  loading: () => <PortalSkeleton view="dashboard" />,
})

const AdminAnnouncementsPage = dynamic(() => import('@/components/admin/AdminAnnouncementsPage').then((module) => module.AdminAnnouncementsPage), {
  loading: () => <PortalSkeleton view="dashboard" />,
})

const AdminProfessorsPage = dynamic(() => import('@/components/admin/AdminProfessorsPage').then((module) => module.AdminProfessorsPage), {
  loading: () => <PortalSkeleton view="dashboard" />,
})

const AdminPeoplePage = dynamic(() => import('@/components/admin/AdminPeoplePage').then((module) => module.AdminPeoplePage), {
  loading: () => <PortalSkeleton view="dashboard" />,
})

const AdminEnrollmentPage = dynamic(() => import('@/components/admin/AdminEnrollmentPage').then((module) => module.AdminEnrollmentPage), {
  loading: () => <PortalSkeleton view="dashboard" />,
})

const StudentProfile = dynamic(() => import('@/components/portal/StudentProfile').then((module) => module.StudentProfile), {
  loading: () => <PortalSkeleton view="profile" />,
})

const AcademicsPage = dynamic(() => import('@/components/portal/AcademicsPage').then((module) => module.AcademicsPage), {
  loading: () => <PortalSkeleton view="academics" />,
})

const EventsPage = dynamic(() => import('@/components/portal/EventsPage').then((module) => module.EventsPage), {
  loading: () => <PortalSkeleton view="events" />,
})

const ProfessorsPage = dynamic(() => import('@/components/portal/ProfessorsPage').then((module) => module.ProfessorsPage), {
  loading: () => <PortalSkeleton view="professors" />,
})

const EnrollmentPage = dynamic(() => import('@/components/portal/EnrollmentPage').then((module) => module.EnrollmentPage), {
  loading: () => <PortalSkeleton view="dashboard" />,
})

const SettingsPage = dynamic(() => import('@/components/portal/SettingsPage').then((module) => module.SettingsPage), {
  loading: () => <PortalSkeleton view="dashboard" />,
})

const HelpSupportPage = dynamic(() => import('@/components/portal/HelpSupportPage').then((module) => module.HelpSupportPage), {
  loading: () => <PortalSkeleton view="dashboard" />,
})

export type FacultyRoster = {
  faculty: FacultyMember
  subjects: any[]
  students: FacultyStudent[]
} | null

export default function PortalWorkspace({ onboardingEnabled, onReady, ...props }: Parameters<typeof StudentDataWrapper>[0] & {
  onboardingEnabled: boolean
  onReady: () => void
}) {
  useEffect(() => { onReady() }, [onReady])

  return (
    <StudentOnboardingProvider student={props.student} enabled={onboardingEnabled && !!props.student && (props.student.role ?? 'student') === props.sessionRole}>
      <StudentDataWrapper {...props} />
      {props.sessionRole === 'student' && <OnboardingDevMount />}
    </StudentOnboardingProvider>
  )
}

function StudentDataWrapper({
  username,
  sessionRole,
  route,
  navigate,
  onLogout,
  student,
  courses,
  sessions,
  studentLoading,
  studentError,
  patchStudent,
  onRetryStudent,
  facultyData,
  facultyLoading,
  onRefreshFaculty,
}: {
  username: string
  sessionRole: string | null
  route: PortalRoute
  navigate: (r: PortalRoute) => void
  onLogout: () => void
  // Portal initial data, lifted to the page component so the
  // post-login transition can gate on its real readiness. The wrapper
  // renders from these props exactly as it rendered from its own
  // useStudentData call before — one fetch, no duplicates.
  student: Student | null
  courses: Course[]
  sessions: Session[]
  studentLoading: boolean
  studentError: string | null
  patchStudent: (patch: Partial<Student>) => void
  onRetryStudent: () => void
  // Faculty roster — also lifted to the page (same reason: the
  // post-login readiness gate includes it for faculty logins, since
  // the faculty landing view renders a skeleton until it lands).
  facultyData: FacultyRoster
  facultyLoading: boolean
  onRefreshFaculty: () => Promise<void>
}) {
  const loading = studentLoading
  const error = studentError

  // ----------------------------------------------------------
  //  Centralized navigation handler.
  //  Every page receives this as `onNavigate` and calls it with
  //  a View string. The routing logic lives HERE, not in each
  //  page component. Adding a new view = adding one case here.
  // ----------------------------------------------------------
  const handleNavigate = useCallback((view: View) => {
    if (view === 'login') {
      onLogout()
      return
    }
    if (route.view === 'login') return
    navigate({
      view: view as PortalRoute['view'],
      branch: route.branch,
      username: route.username,
      role: route.role,
    } as PortalRoute)
  }, [navigate, route, onLogout])

  // ----------------------------------------------------------
  //  Tasks + Events + Professors data — lifted here so it
  //  persists across ALL route switches.
  // ----------------------------------------------------------
  const [tasks, setTasks] = useState<Task[]>([])
  const [tasksLoading, setTasksLoading] = useState(true)
  const [tasksError, setTasksError] = useState<string | null>(null)
  const retryTasks = useCallback(async () => {
    setTasksLoading(true)
    setTasksError(null)
    try {
      const res = await fetch(`/api/tasks?username=${encodeURIComponent(username)}`)
      const data = await res.json()
      if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to load tasks')
      setTasks(data.tasks)
    } catch (error) {
      setTasksError(error instanceof Error ? error.message : 'Network error')
    } finally {
      setTasksLoading(false)
    }
  }, [username])

  const [events, setEvents] = useState<PortalEvent[]>([])
  const [eventsLoading, setEventsLoading] = useState(true)
  const [eventsError, setEventsError] = useState<string | null>(null)

  const [professors, setProfessors] = useState<Professor[]>([])
  const [professorsLoading, setProfessorsLoading] = useState(true)
  const [professorsError, setProfessorsError] = useState<string | null>(null)

  const [enrollment, setEnrollment] = useState<Enrollment | null>(null)
  const [enrollmentLoading, setEnrollmentLoading] = useState(true)
  const [enrollmentError, setEnrollmentError] = useState<string | null>(null)

  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [announcementsLoading, setAnnouncementsLoading] = useState(true)
  const [announcementsError, setAnnouncementsError] = useState<string | null>(null)
  const [announcementReadIds, setAnnouncementReadIds] = useState<string[]>([])

  // Bell inbox notifications for the signed-in account.
  // Lifted for the same reason as announcements: the Topbar lives
  // in the shell, so per-page fetching would refetch on every tab.
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [notificationsLoading, setNotificationsLoading] = useState(true)
  const [notificationsError, setNotificationsError] = useState<string | null>(null)
  const [notificationsMarkError, setNotificationsMarkError] = useState<string | null>(null)
  const [notificationsMarking, setNotificationsMarking] = useState(false)
  const pendingNotificationWrites = useRef(new Set<string>())
  const notificationRefreshVersion = useRef(0)

  const refreshNotifications = useCallback(async () => {
    const version = ++notificationRefreshVersion.current
    setNotificationsLoading(true)
    setNotificationsError(null)
    try {
      const res = await fetch(`/api/notifications?username=${encodeURIComponent(username)}`)
      const data = await res.json()
      if (!res.ok || !data.ok) throw new Error('Notifications unavailable')
      if (version === notificationRefreshVersion.current) setNotifications(data.notifications || [])
    } catch {
      if (version === notificationRefreshVersion.current) setNotificationsError('Could not load notifications.')
    }
    finally {
      if (version === notificationRefreshVersion.current) setNotificationsLoading(false)
    }
  }, [username])

  const markNotificationRead = useCallback(async (id?: string, all?: boolean) => {
    const key = all ? 'all' : id
    const pending = pendingNotificationWrites.current
    if (!key || (all && pending.size > 0)) return false
    if (pending.has(key) || pending.has('all')) return true
    pending.add(key)
    setNotificationsMarking(true)
    setNotificationsMarkError(null)
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, id, all }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) throw new Error('Notification update failed')
      setNotifications(items => items.map(item => all || item._id === id ? { ...item, read: true } : item))
      await refreshNotifications()
      return true
    } catch {
      setNotificationsMarkError('Could not mark notifications as read. Try again.')
      return false
    } finally {
      pending.delete(key)
      setNotificationsMarking(pending.size > 0)
    }
  }, [username, refreshNotifications])

  // Single inbox object for the shell. Memoized so the Topbar bell
  // does not re-render on every wrapper render.
  const inbox = useMemo<NotificationInbox>(() => ({
    notifications,
    loading: notificationsLoading,
    error: notificationsError,
    markError: notificationsMarkError,
    marking: notificationsMarking,
    onRefresh: refreshNotifications,
    onMark: markNotificationRead,
  }), [notifications, notificationsLoading, notificationsError, notificationsMarkError, notificationsMarking, refreshNotifications, markNotificationRead])

  // Faculty roster state lives in the page component (lifted like
  // the student data) so the post-login readiness gate can include
  // it; this wrapper consumes facultyData/facultyLoading from props,
  // and the grade-encoding refresh flows through onRefreshFaculty.

  // Released teaching history for the Previous Records tab. Lifted
  // here for the same reason as facultyData: tab switches unmount
  // pages, so anything a page fetches on mount refetches on every
  // visit and flashes a skeleton like a hard refresh.
  //
  // Permanent rule for future tabs: tab pages never fetch on mount.
  // Shared server data lives in this wrapper. It prefetches in the
  // background once the faculty roster lands, so first visits render
  // instantly, and it never refetches within a session.
  // On-demand fetches belong behind user actions only.
  const [historyData, setHistoryData] = useState<{ terms: any[] } | null>(null)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)

  const fetchHistoryData = useCallback(async () => {
    setHistoryLoading(true)
    setHistoryError(null)
    try {
      const res = await fetch(`/api/faculty/history?username=${encodeURIComponent(username)}`)
      const data = await res.json()
      if (data.ok) setHistoryData({ terms: data.terms || [] })
      else setHistoryError(data.error || 'Failed to load teaching history.')
    } catch {
      setHistoryError('Network error. Please try again.')
    } finally {
      setHistoryLoading(false)
    }
  }, [username])

  // Faculty task groups for the Tasks tab. Prefetched with history
  // below, same once-per-session rule.
  const [taskGroupsData, setTaskGroupsData] = useState<{ groups: any[] } | null>(null)
  const [taskGroupsLoading, setTaskGroupsLoading] = useState(false)
  const [taskGroupsError, setTaskGroupsError] = useState<string | null>(null)

  const fetchTaskGroups = useCallback(async () => {
    setTaskGroupsLoading(true)
    setTaskGroupsError(null)
    try {
      const res = await fetch(`/api/faculty/tasks?username=${encodeURIComponent(username)}`)
      const data = await res.json()
      if (data.ok) setTaskGroupsData({ groups: data.groups || [] })
      else setTaskGroupsError(data.error || 'Failed to load tasks.')
    } catch {
      setTaskGroupsError('Network error. Please try again.')
    } finally {
      setTaskGroupsLoading(false)
    }
  }, [username])

  // Sent history for the faculty Announcements tab (grouped +
  // paginated server-side, newest first, 30-day expiry). Same
  // once-per-session rule: the wrapper prefetches page 1 after the
  // roster lands; page flips call fetchSent(page) which only swaps
  // the panel's data, never the whole route.
  const [sentData, setSentData] = useState<SentHistoryPage | null>(null)
  const [sentLoading, setSentLoading] = useState(false)
  const [sentError, setSentError] = useState<string | null>(null)

  const fetchSent = useCallback(async (page = 1) => {
    setSentLoading(true)
    setSentError(null)
    try {
      const res = await fetch(`/api/notifications/sent?sentBy=${encodeURIComponent(username)}&page=${page}`)
      const data = await res.json()
      if (data.ok) {
        setSentData({
          groups: data.groups || [],
          page: data.page || 1,
          pageSize: data.pageSize || 5,
          total: data.total || 0,
          totalPages: data.totalPages || 1,
        })
      } else {
        setSentError(data.error || 'Failed to load sent history.')
      }
    } catch {
      setSentError('Network error. Please try again.')
    } finally {
      setSentLoading(false)
    }
  }, [username])

  // Events page UI preferences — lifted here so they persist across
  // route switches. Without this, navigating away from Events and
  // back would reset the task-due toggle and category filters.
  const [showTasks, setShowTasks] = useState(true)
  const [enabledCats, setEnabledCats] = useState<Set<EventCategory>>(
    new Set(['academic', 'deadline', 'campus', 'holiday'])
  )

  const loadFeature = useCallback(async (
    signal: AbortSignal,
    feature: string,
    apply: (data: any) => void,
    setLoading: (loading: boolean) => void,
    setError: (error: string | null) => void,
    onMissing?: () => void,
  ) => {
    setLoading(true)
    setError(null)
    const fallback = 'Could not load ' + feature + '.'
    try {
      const response = await fetch('/api/' + feature + '?username=' + encodeURIComponent(username), { signal })
      const data = await response.json()
      if (signal.aborted) return
      if (response.status === 404 && data.code === 'ENROLLMENT_NOT_FOUND' && onMissing) {
        onMissing()
      } else if (response.ok && data.ok) {
        apply(data)
      } else {
        setError(typeof data.error === 'string' ? data.error : fallback)
      }
    } catch {
      if (!signal.aborted) setError(fallback)
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }, [username])

  useEffect(() => {
    const controller = new AbortController()
    void loadFeature(controller.signal, 'tasks', (data) => setTasks(data.tasks), setTasksLoading, setTasksError)
    void loadFeature(controller.signal, 'events', (data) => setEvents(data.events), setEventsLoading, setEventsError)
    void loadFeature(controller.signal, 'professors', (data) => setProfessors(data.professors), setProfessorsLoading, setProfessorsError)
    void loadFeature(controller.signal, 'announcements', (data) => {
      setAnnouncements(data.announcements)
      setAnnouncementReadIds(data.readIds ?? [])
    }, setAnnouncementsLoading, setAnnouncementsError)
    const notificationTimer = window.setTimeout(() => void refreshNotifications(), 0)
    return () => {
      controller.abort()
      window.clearTimeout(notificationTimer)
    }
  }, [loadFeature, refreshNotifications])

  const needsEnrollment = sessionRole === 'student' || route.view === 'enrollment'
  useEffect(() => {
    if (!needsEnrollment) return
    const controller = new AbortController()
    void loadFeature(controller.signal, 'enrollment', (data) => setEnrollment(data.enrollment ?? null), setEnrollmentLoading, setEnrollmentError, () => setEnrollment(null))
    return () => controller.abort()
  }, [loadFeature, needsEnrollment])

  // The workspace stays mounted for the session. Prefetch once when its
  // faculty roster arrives, and leave failed requests to the tab's Retry.
  const facultyPrefetched = useRef(false)
  useEffect(() => {
    if (!facultyData || facultyPrefetched.current) return
    facultyPrefetched.current = true
    void fetchHistoryData()
    void fetchTaskGroups()
    void fetchSent()
  }, [facultyData, fetchHistoryData, fetchTaskGroups, fetchSent])

  if (loading) {
    return <PortalSkeleton view={route.view} />
  }

  if (error || !student) {
    return (
      <div className="min-h-dvh bg-slate-50 grid place-items-center px-4">
        <div className="text-center max-w-sm">
          <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-3">
            <AlertTriangle className="w-6 h-6 text-red-500" />
          </div>
          <p className="text-sm font-medium text-slate-900">Couldn&apos;t load your portal data</p>
          <p className="text-xs text-slate-500 mt-1">{error || 'Your session may have expired. Try again or go back to login.'}</p>
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={onRetryStudent}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#153357] text-white text-sm font-semibold hover:bg-[#0f2744] dark:hover:bg-[#1e4a77]"
            >
              <RotateCcw className="w-4 h-4" /> Try again
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-surface text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Back to login
            </button>
          </div>
        </div>
      </div>
    )
  }

  // ----------------------------------------------------------
  //  Render the right page based on route.view.
  //  Each page receives `onNavigate` + `onLogout` + its data props.
  //  No individual navigation callbacks — just `onNavigate`.
  // ----------------------------------------------------------

  // Admin users get the admin portal: dashboard (school stats) and
  // one screen per management surface. Shared pages render
  // through the common blocks below so the sidebar
  // and top bar never change between tabs.
  if (route.view !== 'login' && route.role === 'admin') {
    if (route.view === 'release-queue') {
      return (
        <AdminReleasePage
          student={student}
          onNavigate={handleNavigate}
          onLogout={onLogout}
          events={events}
          professors={professors}
          tasks={tasks}
          inbox={inbox}
        />
      )
    }
    if (route.view === 'admin-events') {
      return (
        <AdminEventsPage
          student={student}
          onNavigate={handleNavigate}
          onLogout={onLogout}
          events={events}
          professors={professors}
          tasks={tasks}
          inbox={inbox}
        />
      )
    }
    if (route.view === 'admin-announcements') {
      return (
        <AdminAnnouncementsPage
          student={student}
          onNavigate={handleNavigate}
          onLogout={onLogout}
          events={events}
          professors={professors}
          tasks={tasks}
          inbox={inbox}
        />
      )
    }
    if (route.view === 'admin-professors') {
      return (
        <AdminProfessorsPage
          student={student}
          onNavigate={handleNavigate}
          onLogout={onLogout}
          events={events}
          professors={professors}
          tasks={tasks}
          inbox={inbox}
        />
      )
    }
    if (route.view === 'admin-people') {
      return (
        <AdminPeoplePage
          student={student}
          onNavigate={handleNavigate}
          onLogout={onLogout}
          events={events}
          professors={professors}
          tasks={tasks}
          inbox={inbox}
        />
      )
    }
    if (route.view === 'admin-enrollment') {
      return (
        <AdminEnrollmentPage
          student={student}
          onNavigate={handleNavigate}
          onLogout={onLogout}
          events={events}
          professors={professors}
          tasks={tasks}
          inbox={inbox}
        />
      )
    }
    // Settings, help, profile and notifications use the shared pages
    // below. Any other admin view opens the stats dashboard.
    if (route.view !== 'settings' && route.view !== 'help' && route.view !== 'profile' && route.view !== 'notifications') {
      return (
        <AdminDashboardPage
          student={student}
          onNavigate={handleNavigate}
          onLogout={onLogout}
          events={events}
          professors={professors}
          tasks={tasks}
          inbox={inbox}
        />
      )
    }
  }

  if (route.view === 'dashboard' && route.role === 'faculty') {
    return (
      <FacultyDashboard
        student={student}
        courses={courses}
        sessions={sessions}
        onNavigate={handleNavigate}
        onLogout={onLogout}
        events={events}
        professors={professors}
        tasks={tasks}
        inbox={inbox}
        announcements={announcements}
        announcementReadIds={announcementReadIds}
        announcementsStatus={announcementsLoading ? 'loading' : announcementsError ? 'error' : undefined}
        facultyData={facultyData}
        facultyLoading={facultyLoading}
      />
    )
  }

  if (route.view === 'my-students' && route.role === 'faculty') {
    return (
      <FacultyStudentsPage
        student={student}
        courses={courses}
        sessions={sessions}
        onNavigate={handleNavigate}
        onLogout={onLogout}
        events={events}
        professors={professors}
        tasks={tasks}
        inbox={inbox}
        announcements={announcements}
        facultyData={facultyData}
        facultyLoading={facultyLoading}
      />
    )
  }

  if (route.view === 'grade-encoding' && route.role === 'faculty') {
    return (
      <FacultyGradeEncodingPage
        student={student}
        courses={courses}
        sessions={sessions}
        onNavigate={handleNavigate}
        onLogout={onLogout}
        events={events}
        professors={professors}
        tasks={tasks}
        inbox={inbox}
        announcements={announcements}
        facultyData={facultyData}
        facultyLoading={facultyLoading}
        onRefresh={onRefreshFaculty}
      />
    )
  }

  if (route.view === 'previous-records' && route.role === 'faculty') {
    return (
      <FacultyPreviousRecordsPage
        student={student}
        onNavigate={handleNavigate}
        onLogout={onLogout}
        events={events}
        professors={professors}
        tasks={tasks}
        inbox={inbox}
        facultyData={facultyData}
        facultyLoading={facultyLoading}
        historyData={historyData}
        historyLoading={historyLoading}
        historyError={historyError}
        onFetchHistory={fetchHistoryData}
      />
    )
  }

  if (route.view === 'announcements' && route.role === 'faculty') {
    return (
      <FacultyAnnouncementsPage
        student={student}
        onNavigate={handleNavigate}
        onLogout={onLogout}
        events={events}
        professors={professors}
        tasks={tasks}
        facultyData={facultyData}
        facultyLoading={facultyLoading}
        inbox={inbox}
        sentData={sentData}
        sentLoading={sentLoading}
        sentError={sentError}
        onFetchSent={fetchSent}
      />
    )
  }

  if (route.view === 'schedule' && route.role === 'faculty') {
    return (
      <FacultySchedulePage
        student={student}
        courses={courses}
        sessions={sessions}
        onNavigate={handleNavigate}
        onLogout={onLogout}
        events={events}
        professors={professors}
        tasks={tasks}
        inbox={inbox}
        facultyData={facultyData}
        facultyLoading={facultyLoading}
      />
    )
  }

  if (route.view === 'tasks' && route.role === 'faculty') {
    return (
      <FacultyTasksPage
        student={student}
        onNavigate={handleNavigate}
        onLogout={onLogout}
        events={events}
        professors={professors}
        tasks={tasks}
        inbox={inbox}
        facultyData={facultyData}
        facultyLoading={facultyLoading}
        taskGroupsData={taskGroupsData}
        taskGroupsLoading={taskGroupsLoading}
        taskGroupsError={taskGroupsError}
        onFetchTaskGroups={fetchTaskGroups}
      />
    )
  }

  if (route.view === 'profile') {
    return (
      <StudentProfile
        student={student}
        onNavigate={handleNavigate}
        onLogout={onLogout}
        events={events}
        professors={professors}
        tasks={tasks}
        inbox={inbox}
        facultyData={facultyData}
      />
    )
  }

  if (route.view === 'notifications') {
    return (
      <PortalShell student={student} active="notifications" onNavigate={handleNavigate} onLogout={onLogout}
        events={events} professors={professors} tasks={tasks} inbox={inbox} facultyData={facultyData} taskGroups={taskGroupsData?.groups}>
        <NotificationsPage student={student} inbox={inbox} onHome={() => handleNavigate('dashboard')} />
      </PortalShell>
    )
  }

  if (route.view === 'academics') {
    return (
      <AcademicsPage
        student={student}
        onNavigate={handleNavigate}
        onLogout={onLogout}
        tasks={tasks}
        inbox={inbox}
        tasksLoading={tasksLoading}
        tasksError={tasksError}
        setTasks={setTasks}
        onRetryTasks={retryTasks}
        events={events}
        professors={professors}
      />
    )
  }

  if (route.view === 'events') {
    return (
      <EventsPage
        student={student}
        onNavigate={handleNavigate}
        onLogout={onLogout}
        events={events}
        eventsLoading={eventsLoading}
        eventsError={eventsError}
        tasks={tasks}
        inbox={inbox}
        showTasks={showTasks}
        setShowTasks={setShowTasks}
        enabledCats={enabledCats}
        setEnabledCats={setEnabledCats}
        professors={professors}
      />
    )
  }

  if (route.view === 'professors') {
    return (
      <ProfessorsPage
        student={student}
        professors={professors}
        courses={courses}
        onNavigate={handleNavigate}
        onLogout={onLogout}
        events={events}
        tasks={tasks}
        inbox={inbox}
      />
    )
  }

  if (route.view === 'enrollment') {
    return (
      <EnrollmentPage
        student={student}
        enrollment={enrollment}
        enrollmentLoading={enrollmentLoading}
        enrollmentError={enrollmentError}
        onNavigate={handleNavigate}
        onLogout={onLogout}
        events={events}
        professors={professors}
        tasks={tasks}
        inbox={inbox}
      />
    )
  }

  if (route.view === 'settings') {
    return (
      <SettingsPage
        student={student}
        onNavigate={handleNavigate}
        onLogout={onLogout}
        events={events}
        professors={professors}
        tasks={tasks}
        inbox={inbox}
        facultyData={facultyData}
        onStudentPatch={patchStudent}
      />
    )
  }

  if (route.view === 'help') {
    return (
      <HelpSupportPage
        student={student}
        onNavigate={handleNavigate}
        onLogout={onLogout}
        events={events}
        professors={professors}
        tasks={tasks}
        inbox={inbox}
      />
    )
  }

  return (
    <StudentDashboard
      student={student}
      courses={courses}
      sessions={sessions}
      onNavigate={handleNavigate}
      onLogout={onLogout}
      events={events}
      professors={professors}
      tasks={tasks}
      announcements={announcements}
      announcementReadIds={announcementReadIds}
      announcementsStatus={announcementsLoading ? 'loading' : announcementsError ? 'error' : undefined}
      inbox={inbox}
    />
  )
}
