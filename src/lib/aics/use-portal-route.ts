'use client'

import { useCallback, useEffect, useSyncExternalStore } from 'react'

// ============================================================
//  Client-side URL routing via the History API
// ============================================================
//  URL structure:
//
//    /portal/login                                         → login page
//    /portal/{branch}/student/{username}                   → student dashboard
//    /portal/{branch}/student/{username}/profile           → student profile
//    /portal/{branch}/student/{username}/academics         → academics
//    /portal/{branch}/student/{username}/events             → events
//    /portal/{branch}/student/{username}/professors        → professors
//    /portal/{branch}/student/{username}/enrollment         → enrollment
//    /portal/{branch}/student/{username}/settings           → settings
//    /portal/{branch}/faculty/{username}                    → faculty dashboard (future)
//    /portal/{branch}/admin/{username}                      → admin release queue
//
//  The `role` field on each route determines which portal
//  shell to render (student vs faculty vs admin).
// ============================================================

export type PortalRole = 'student' | 'faculty' | 'admin'
export type SettingsSection = 'profile' | 'security' | 'notifications' | 'privacy' | 'appearance'
export type AcademicsTab = 'grades' | 'subjects' | 'tasks' | 'materials'

export type PortalRoute =
  | { view: 'login' }
  | { view: 'dashboard'; branch: string; username: string; role: PortalRole; focus?: 'announcements' | 'getting-started' }
  | { view: 'profile'; branch: string; username: string; role: PortalRole; focus?: 'profile' }
  | { view: 'academics'; branch: string; username: string; role: PortalRole; tab?: AcademicsTab; taskId?: string; subjectCode?: string }
  | { view: 'events'; branch: string; username: string; role: PortalRole }
  | { view: 'notifications'; branch: string; username: string; role: PortalRole }
  | { view: 'professors'; branch: string; username: string; role: PortalRole }
  | { view: 'enrollment'; branch: string; username: string; role: PortalRole }
  | { view: 'settings'; branch: string; username: string; role: PortalRole; section?: SettingsSection; focus?: 'photo' | 'password' }
  | { view: 'my-students'; branch: string; username: string; role: PortalRole }
  | { view: 'grade-encoding'; branch: string; username: string; role: PortalRole }
  | { view: 'previous-records'; branch: string; username: string; role: PortalRole }
  | { view: 'announcements'; branch: string; username: string; role: PortalRole }
  | { view: 'schedule'; branch: string; username: string; role: PortalRole }
  | { view: 'tasks'; branch: string; username: string; role: PortalRole }
  | { view: 'help'; branch: string; username: string; role: PortalRole }
  | { view: 'release-queue'; branch: string; username: string; role: PortalRole }
  | { view: 'admin-events'; branch: string; username: string; role: PortalRole }
  | { view: 'admin-announcements'; branch: string; username: string; role: PortalRole }
  | { view: 'admin-professors'; branch: string; username: string; role: PortalRole }
  | { view: 'admin-people'; branch: string; username: string; role: PortalRole }
  | { view: 'admin-enrollment'; branch: string; username: string; role: PortalRole }

/** Parse a URL pathname into a PortalRoute. Exported for the shared
 *  page-title system (and any future path-derived concern) so URL
 *  parsing stays defined in exactly one place. */
export function parsePath(path: string): PortalRoute {
  const location = new URL(path, 'http://portal.local')
  const parts = location.pathname.replace(/^\/+|\/+$/g, '').split('/')
  if (parts[0] !== 'portal') return { view: 'login' }
  if (parts[1] === 'login') return { view: 'login' }

  // Role segment: parts[2] is 'student', 'faculty', or 'admin'
  const roleSegment = parts[2]
  if ((roleSegment === 'student' || roleSegment === 'faculty' || roleSegment === 'admin') && parts[3]) {
    const branch = decodeURIComponent(parts[1])
    const username = decodeURIComponent(parts[3])
    const role = roleSegment as PortalRole

    // Admin tabs map to admin-* view ids. Same URL words as the
    // student portal (/events, /professors, /enrollment) but the
    // role segment above scopes them, so no ambiguity. Shared pages
    // (settings / help / profile) fall through to the mapping below.
    if (role === 'admin') {
      const seg = parts[4] ?? ''
      if (seg === 'release-queue') {
        return { view: 'release-queue', branch, username, role }
      }
      if (seg === 'events') {
        return { view: 'admin-events', branch, username, role }
      }
      if (seg === 'announcements') {
        return { view: 'admin-announcements', branch, username, role }
      }
      if (seg === 'professors') {
        return { view: 'admin-professors', branch, username, role }
      }
      if (seg === 'people') {
        return { view: 'admin-people', branch, username, role }
      }
      if (seg === 'enrollment') {
        return { view: 'admin-enrollment', branch, username, role }
      }
    }

    if (parts[4] === 'profile') {
      return { view: 'profile', branch, username, role, ...(location.hash === '#profile' ? { focus: 'profile' as const } : {}) }
    }
    if (parts[4] === 'academics') {
      const tab = location.searchParams.get('tab')
      return { view: 'academics', branch, username, role,
        ...(['grades', 'subjects', 'tasks', 'materials'].includes(tab ?? '') ? { tab: tab as AcademicsTab } : {}),
        ...(tab === 'tasks' && location.searchParams.get('task') ? { taskId: location.searchParams.get('task')!, subjectCode: location.searchParams.get('subject') ?? '' } : {}) }
    }
    if (parts[4] === 'events') {
      return { view: 'events', branch, username, role }
    }
    if (parts[4] === 'notifications') {
      return { view: 'notifications', branch, username, role }
    }
    if (parts[4] === 'professors') {
      return { view: 'professors', branch, username, role }
    }
    if (parts[4] === 'enrollment') {
      return { view: 'enrollment', branch, username, role }
    }
    if (parts[4] === 'settings') {
      const section = location.searchParams.get('section')
      const focus = location.hash.slice(1)
      return { view: 'settings', branch, username, role,
        ...(['profile', 'security', 'notifications', 'privacy', 'appearance'].includes(section ?? '') ? { section: section as SettingsSection } : {}),
        ...(['photo', 'password'].includes(focus) ? { focus: focus as 'photo' | 'password' } : {}) }
    }
    if (parts[4] === 'my-students') {
      return { view: 'my-students', branch, username, role }
    }
    if (parts[4] === 'grade-encoding') {
      return { view: 'grade-encoding', branch, username, role }
    }
    if (parts[4] === 'previous-records') {
      return { view: 'previous-records', branch, username, role }
    }
    if (parts[4] === 'announcements') {
      return { view: 'announcements', branch, username, role }
    }
    if (parts[4] === 'schedule') {
      return { view: 'schedule', branch, username, role }
    }
    if (parts[4] === 'tasks') {
      return { view: 'tasks', branch, username, role }
    }
    if (parts[4] === 'help') {
      return { view: 'help', branch, username, role }
    }
    const focus = location.hash.slice(1)
    return { view: 'dashboard', branch, username, role, ...(focus === 'announcements' || focus === 'getting-started' ? { focus } : {}) }
  }
  return { view: 'login' }
}

/** Convert a PortalRoute into a URL pathname. */
export function routeToPath(route: PortalRoute): string {
  switch (route.view) {
    case 'login':
      return '/portal/login'
    case 'dashboard':
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}${route.focus ? `#${route.focus}` : ''}`
    case 'profile':
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}/profile${route.focus ? '#profile' : ''}`
    case 'academics': {
      const query = new URLSearchParams()
      if (route.tab) query.set('tab', route.tab)
      if (route.tab === 'tasks' && route.taskId) {
        query.set('task', route.taskId)
        if (route.subjectCode) query.set('subject', route.subjectCode)
      }
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}/academics${query.size ? `?${query}` : ''}`
    }
    case 'events':
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}/events`
    case 'notifications':
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}/notifications`
    case 'professors':
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}/professors`
    case 'enrollment':
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}/enrollment`
    case 'settings':
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}/settings${route.section ? `?section=${route.section}` : ''}${route.focus ? `#${route.focus}` : ''}`
    case 'my-students':
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}/my-students`
    case 'grade-encoding':
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}/grade-encoding`
    case 'previous-records':
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}/previous-records`
    case 'announcements':
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}/announcements`
    case 'schedule':
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}/schedule`
    case 'tasks':
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}/tasks`
    case 'help':
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}/help`
    case 'release-queue':
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}/release-queue`
    case 'admin-events':
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}/events`
    case 'admin-announcements':
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}/announcements`
    case 'admin-professors':
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}/professors`
    case 'admin-people':
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}/people`
    case 'admin-enrollment':
      return `/portal/${encodeURIComponent(route.branch)}/${route.role}/${encodeURIComponent(route.username)}/enrollment`
  }
}

// ------------------------------------------------------------
//  useSyncExternalStore plumbing
// ------------------------------------------------------------

let cachedPath: string | null = null
let cachedPathKey = ''

function getSnapshot(): string {
  const path = window.location.pathname + window.location.search + window.location.hash
  if (path !== cachedPathKey) {
    cachedPath = path
    cachedPathKey = path
  }
  return cachedPath!
}

function getServerSnapshot(): string {
  return '/'
}

function subscribe(callback: () => void): () => void {
  window.addEventListener('popstate', callback)
  window.addEventListener('pushstate', callback)
  window.addEventListener('hashchange', callback)
  return () => {
    window.removeEventListener('popstate', callback)
    window.removeEventListener('pushstate', callback)
    window.removeEventListener('hashchange', callback)
  }
}

/**
 * Hook that syncs the browser URL with the current portal screen.
 *
 * On mount, if the URL is `/` (root), it redirects to `/portal/login`
 * (the page.tsx auth guard will then redirect to the dashboard if the
 * user is already authenticated).
 */
export function usePortalRoute() {
  const path = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  // If the app loaded at bare `/`, replace the URL with `/portal/login`.
  // The auth guard in page.tsx will redirect to the dashboard if the
  // user is already logged in.
  useEffect(() => {
    if (window.location.pathname === '/') {
      window.history.replaceState({ view: 'login' }, '', '/portal/login')
      window.dispatchEvent(new Event('pushstate'))
    }
  }, [])

  const route = parsePath(path)

  const navigate = useCallback((newRoute: PortalRoute, { mainTransition }: { mainTransition?: 'focus' | 'scroll' } = {}) => {
    const newPath = routeToPath(newRoute)
    window.history.pushState(mainTransition ? { ...newRoute, phoneNavigation: mainTransition } : newRoute, '', newPath)
    window.dispatchEvent(new Event('pushstate'))
  }, [])

  return { route, navigate }
}
