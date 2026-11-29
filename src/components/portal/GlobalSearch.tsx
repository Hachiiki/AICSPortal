'use client'

import { useEffect, useMemo, useRef, useState, useId } from 'react'
import {
  Search,
  Home,
  GraduationCap,
  CalendarDays,
  Users,
  User,
  BookOpen,
  FileText,
  ClipboardList,
  CornerDownLeft,
  Megaphone,
  Archive,
  Stamp,
  Landmark,
  Settings,
  CircleHelp,
  X,
  type LucideIcon,
} from 'lucide-react'
import type { View, Student } from '@/lib/aics/types'
import type { PortalEvent } from '@/lib/aics/events'
import { CATEGORY_LABELS } from '@/lib/aics/events'
import type { Professor } from '@/lib/aics/professors'
import { formatTaskDueDate, type Task } from '@/lib/aics/tasks'
import { EmptyState } from './EmptyState'
import { usePortalRoute } from '@/lib/aics/use-portal-route'

interface GlobalSearchProps {
  student: Student
  events?: PortalEvent[]
  professors?: Professor[]
  tasks?: Task[]
  // Faculty teaching data for a role-aware index. Students never
  // receive this, so their index cannot leak other users' records.
  facultyData?: { subjects: any[]; students: any[] } | null
  taskGroups?: { title: string; subjectCode: string }[]
  onNavigate: (view: View) => void
  surface?: 'inline' | 'dialog'
  onSelect?: () => void
  onEscape?: () => void
}

// A single entry in the searchable index.
interface SearchItem {
  id: string
  type: ResultType
  label: string
  hint: string
  icon: LucideIcon
  view: View
  // Lowercased haystack used for matching.
  keywords: string
  taskId?: string
  subjectCode?: string
}

type ResultType = 'Page' | 'Subject' | 'Student' | 'Professor' | 'Event' | 'Task' | 'Document'

// Order in which result groups are displayed.
const GROUP_ORDER: ResultType[] = ['Page', 'Subject', 'Student', 'Professor', 'Event', 'Task', 'Document']

const GROUP_LABELS: Record<ResultType, string> = {
  Page: 'Pages',
  Subject: 'Subjects',
  Student: 'My Students',
  Professor: 'Professors',
  Event: 'Events',
  Task: 'Tasks',
  Document: 'Documents',
}

// Pages the user can jump to. Shown verbatim when the search is empty
// (focused with no query) so the search doubles as quick navigation.
// Role-filtered: a role only ever sees pages inside its own portal,
// so search can never offer a door into another role's screens.
const STUDENT_QUICK_LINKS: SearchItem[] = [
  { id: 'page-dashboard', type: 'Page', label: 'Dashboard', hint: 'Overview & today\'s classes', icon: Home, view: 'dashboard', keywords: 'dashboard home overview' },
  { id: 'page-academics', type: 'Page', label: 'Academics', hint: 'Grades, subjects & tasks', icon: GraduationCap, view: 'academics', keywords: 'academics grades subjects tasks school' },
  { id: 'page-events', type: 'Page', label: 'Events', hint: 'School calendar', icon: CalendarDays, view: 'events', keywords: 'events calendar schedule holiday deadline campus' },
  { id: 'page-professors', type: 'Page', label: 'Professors', hint: 'Faculty directory', icon: Users, view: 'professors', keywords: 'professors faculty teacher instructor directory' },
  { id: 'page-profile', type: 'Page', label: 'Profile', hint: 'Student ID & documents', icon: User, view: 'profile', keywords: 'profile id card account documents settings' },
  { id: 'page-help', type: 'Page', label: 'Help & Support', hint: 'FAQs & contact', icon: CircleHelp, view: 'help', keywords: 'help support faq contact it office' },
]

const FACULTY_QUICK_LINKS: SearchItem[] = [
  { id: 'page-dashboard', type: 'Page', label: 'Dashboard', hint: 'Subjects & announcements', icon: Home, view: 'dashboard', keywords: 'dashboard home overview' },
  { id: 'page-my-students', type: 'Page', label: 'My Students', hint: 'Class rosters', icon: Users, view: 'my-students', keywords: 'students roster classes my students' },
  { id: 'page-grade-encoding', type: 'Page', label: 'Grade Encoding', hint: 'Encode prelim, midterm & finals', icon: GraduationCap, view: 'grade-encoding', keywords: 'grades encoding prelim midterm finals encode' },
  { id: 'page-previous-records', type: 'Page', label: 'Previous Records', hint: 'Released teaching history', icon: Archive, view: 'previous-records', keywords: 'history previous records archive past' },
  { id: 'page-announcements', type: 'Page', label: 'Announcements', hint: 'Post updates', icon: Megaphone, view: 'announcements', keywords: 'announcements post publish update' },
  { id: 'page-schedule', type: 'Page', label: 'Schedule', hint: 'Weekly classes', icon: CalendarDays, view: 'schedule', keywords: 'schedule calendar weekly classes timetable' },
  { id: 'page-tasks', type: 'Page', label: 'Tasks', hint: 'Post work & close submissions', icon: ClipboardList, view: 'tasks', keywords: 'tasks assignments post close submissions' },
  { id: 'page-profile', type: 'Page', label: 'Profile', hint: 'Faculty information', icon: User, view: 'profile', keywords: 'profile account information' },
  { id: 'page-help', type: 'Page', label: 'Help & Support', hint: 'FAQs & contact', icon: CircleHelp, view: 'help', keywords: 'help support faq contact it office' },
]

const ADMIN_QUICK_LINKS: SearchItem[] = [
  { id: 'page-dashboard', type: 'Page', label: 'Dashboard', hint: 'School-wide stats & branch overview', icon: Home, view: 'dashboard', keywords: 'dashboard stats overview school enrollment gpa branches admin' },
  { id: 'page-release-queue', type: 'Page', label: 'Release Queue', hint: 'Approve submitted grades', icon: Stamp, view: 'release-queue', keywords: 'release queue approve grades submitted admin' },
  { id: 'page-admin-events', type: 'Page', label: 'Events', hint: 'Manage the school calendar', icon: CalendarDays, view: 'admin-events', keywords: 'events calendar manage edit create delete holiday deadline campus academic' },
  { id: 'page-admin-announcements', type: 'Page', label: 'Announcements', hint: 'Post, edit & remove deck posts', icon: Megaphone, view: 'admin-announcements', keywords: 'announcements posts deck manage edit publish urgent expiry' },
  { id: 'page-admin-professors', type: 'Page', label: 'Professors', hint: 'Manage the faculty directory', icon: GraduationCap, view: 'admin-professors', keywords: 'professors faculty directory manage office hours room email' },
  { id: 'page-admin-people', type: 'Page', label: 'Students & Faculty', hint: 'Everyone, across all branches', icon: Users, view: 'admin-people', keywords: 'people directory students faculty accounts everyone branches roster users' },
  { id: 'page-admin-enrollment', type: 'Page', label: 'Enrollment', hint: 'Override steps & post payments', icon: Landmark, view: 'admin-enrollment', keywords: 'enrollment registrar steps override payments fees assessment balance tuition collections' },
  { id: 'page-settings', type: 'Page', label: 'Settings', hint: 'Account & preferences', icon: Settings, view: 'settings', keywords: 'settings account preferences' },
  { id: 'page-help', type: 'Page', label: 'Help & Support', hint: 'FAQs & contact', icon: CircleHelp, view: 'help', keywords: 'help support faq contact it office' },
]

function quickLinksFor(role?: string): SearchItem[] {
  if (role === 'faculty') return FACULTY_QUICK_LINKS
  if (role === 'admin') return ADMIN_QUICK_LINKS
  return STUDENT_QUICK_LINKS
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

// Build the searchable index for the current role. Students index
// their own subjects, documents, and tasks. Faculty index their
// taught subjects, their own roster (landing on My Students, never
// on grades), and their posted task groups. Professors directory
// and school events stay student-only since faculty have no screens
// for them. Admins get pages only.
function buildIndex(
  student: Student,
  events?: PortalEvent[],
  professors?: Professor[],
  tasks?: Task[],
  facultyData?: { subjects: any[]; students: any[] } | null,
  taskGroups?: { title: string; subjectCode: string }[],
): SearchItem[] {
  const role = student.role ?? 'student'
  const items: SearchItem[] = [...quickLinksFor(role)]

  if (role === 'faculty') {
    const seen = new Set<string>()
    for (const s of facultyData?.subjects ?? []) {
      if (!s?.code || seen.has(s.code)) continue
      seen.add(s.code)
      items.push({
        id: `subject-${s.code}`,
        type: 'Subject',
        label: s.title || s.code,
        hint: `${s.code} · Grade Encoding`,
        icon: BookOpen,
        view: 'grade-encoding',
        keywords: `${s.code} ${s.title || ''} subject`.toLowerCase(),
      })
    }
    for (const s of facultyData?.students ?? []) {
      items.push({
        id: `roster-${s.username}`,
        type: 'Student',
        label: s.fullName,
        hint: `${s.studentNumber || ''} · ${s.section || ''}`.trim(),
        icon: User,
        view: 'my-students',
        keywords: `${s.fullName} ${s.studentNumber || ''} ${s.username || ''} student`.toLowerCase(),
      })
    }
    for (const t of taskGroups ?? []) {
      items.push({
        id: `ftask-${t.subjectCode}-${t.title}`,
        type: 'Task',
        label: t.title,
        hint: `${t.subjectCode} · posted by you`,
        icon: ClipboardList,
        view: 'tasks',
        keywords: `${t.title} ${t.subjectCode} task assignment`.toLowerCase(),
      })
    }
    return items
  }

  if (role === 'admin') {
    return items
  }

  for (const s of student.subjects ?? []) {
    items.push({
      id: `subject-${s.code}`,
      type: 'Subject',
      label: s.title,
      hint: `${s.code} · ${s.professor || 'No professor'}`,
      icon: BookOpen,
      view: 'academics',
      keywords: `${s.code} ${s.title} ${s.professor} ${s.professorEmail} subject`.toLowerCase(),
    })
  }

  for (const d of student.documents ?? []) {
    items.push({
      id: `doc-${d.name}`,
      type: 'Document',
      label: d.name,
      hint: d.submitted ? `Submitted${d.dateSubmitted ? ' ' + formatDate(d.dateSubmitted) : ''}` : 'Not submitted',
      icon: FileText,
      view: 'profile',
      keywords: `${d.name} document requirement`.toLowerCase(),
    })
  }

  for (const p of professors ?? []) {
    items.push({
      id: `prof-${p._id}`,
      type: 'Professor',
      label: p.name,
      hint: [p.room, p.email].filter(Boolean).join(' · '),
      icon: Users,
      view: 'professors',
      keywords: `${p.name} ${p.email} ${p.room} ${p.officeHours} professor faculty`.toLowerCase(),
    })
  }

  for (const e of events ?? []) {
    items.push({
      id: `event-${e._id}`,
      type: 'Event',
      label: e.title,
      hint: `${formatDate(e.date)} · ${CATEGORY_LABELS[e.category] ?? e.category}`,
      icon: CalendarDays,
      view: 'events',
      keywords: `${e.title} ${e.description ?? ''} ${CATEGORY_LABELS[e.category] ?? ''} event`.toLowerCase(),
    })
  }

  for (const t of tasks ?? []) {
    items.push({
      id: `task-${t._id}`,
      taskId: t._id,
      subjectCode: t.subjectCode,
      type: 'Task',
      label: t.title,
      hint: `${t.subjectCode} · ${t.type} · due\u00a0${formatTaskDueDate(t.dueDate).replaceAll(' ', '\u00a0')}`,
      icon: ClipboardList,
      view: 'academics',
      keywords: `${t.title} ${t.subjectCode} ${t.type} ${t.description ?? ''} task assignment`.toLowerCase(),
    })
  }

  return items
}

interface MatchedItem extends SearchItem {
  score: number
}

function searchIndex(index: SearchItem[], query: string): SearchItem[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const tokens = q.split(/\s+/).filter(Boolean)
  const matched: MatchedItem[] = []

  for (const item of index) {
    const label = item.label.toLowerCase()
    const hint = item.hint.toLowerCase()
    let score = 0
    let allTokensMatched = true

    for (const token of tokens) {
      if (label.includes(token)) {
        score += label.startsWith(token) ? 50 : 30
      } else if (hint.includes(token)) {
        score += 15
      } else if (item.keywords.includes(token)) {
        score += 8
      } else {
        allTokensMatched = false
        break
      }
    }

    if (allTokensMatched) {
      // Prefer page results slightly so navigation wins ties.
      if (item.type === 'Page') score += 5
      matched.push({ ...item, score })
    }
  }

  matched.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))

  // Cap results so the dropdown stays manageable — at most 3 per group,
  // 8 total.
  const perGroup = new Map<ResultType, number>()
  const out: SearchItem[] = []
  for (const m of matched) {
    const count = perGroup.get(m.type) ?? 0
    if (count >= 3) continue
    perGroup.set(m.type, count + 1)
    out.push(m)
    if (out.length >= 8) break
  }
  return out
}

export function GlobalSearch({ student, events, professors, tasks, facultyData, taskGroups, onNavigate, surface = 'inline', onSelect, onEscape }: GlobalSearchProps) {
  const { navigate } = usePortalRoute()
  const [query, setQuery] = useState('')
  const [hasSearched, setHasSearched] = useState(false)
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const resultsRef = useRef<HTMLDivElement>(null)
  const searchId = useId()
  const optionId = (id: string) => `${searchId}-option-${encodeURIComponent(id)}`

  const roleLinks = useMemo(() => quickLinksFor(student.role), [student.role])

  const index = useMemo(
    () => hasSearched ? buildIndex(student, events, professors, tasks, facultyData, taskGroups) : [],
    [hasSearched, student, events, professors, tasks, facultyData, taskGroups],
  )

  // Empty query → quick links; otherwise filter the full index.
  const results = useMemo(() => {
    if (!query.trim()) return roleLinks
    return searchIndex(index, query)
  }, [index, query, roleLinks])

  // Group results for display.
  const grouped = useMemo(() => {
    const map = new Map<ResultType, SearchItem[]>()
    for (const r of results) {
      const arr = map.get(r.type) ?? []
      arr.push(r)
      map.set(r.type, arr)
    }
    return GROUP_ORDER.filter((g) => map.has(g)).map((g) => ({ type: g, items: map.get(g)! }))
  }, [results])

  // Running flat index so keyboard nav can map activeIndex → item.
  const flat = useMemo(() => grouped.flatMap(group => group.items), [grouped])


  useEffect(() => {
    const list = resultsRef.current
    const option = flat[activeIndex] && document.getElementById(`${searchId}-option-${encodeURIComponent(flat[activeIndex].id)}`)
    if (!open || !list || !option) return
    const bounds = list.getBoundingClientRect()
    const item = option.getBoundingClientRect()
    // Scroll the results only, keeping the sticky search and the page still.
    if (item.top < bounds.top) list.scrollTop -= bounds.top - item.top
    else if (item.bottom > bounds.bottom) list.scrollTop += item.bottom - bounds.bottom
  }, [open, activeIndex, flat, searchId])

  // Close on outside pointer interaction.
  useEffect(() => {
    if (!open) return
    const handlePointer = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', handlePointer)
    return () => document.removeEventListener('pointerdown', handlePointer)
  }, [open])

  // Global Ctrl/Cmd+K to focus the search.
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [])

  const choose = (item: SearchItem) => {
    onSelect?.()
    if (item.taskId && item.view === 'academics') {
      navigate({ view: 'academics', branch: student.branch, username: student.username, role: 'student', tab: 'tasks', taskId: item.taskId, subjectCode: item.subjectCode })
    } else onNavigate(item.view)
    setQuery('')
    setActiveIndex(0)
    setOpen(false)
    inputRef.current?.blur()
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActiveIndex((i) => Math.max(0, Math.min(i + 1, results.length - 1)))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const item = flat[activeIndex]
      if (item) choose(item)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (surface === 'dialog' && (!open || !query.trim())) { onEscape?.(); return }
      setOpen(false)
      setQuery('')
      setActiveIndex(0)
      if (surface === 'inline') inputRef.current?.blur()
    }
  }

  return (
    <div ref={containerRef} className={surface === 'dialog' ? 'flex min-h-0 w-full flex-1 flex-col' : 'relative w-full max-w-md'} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }}>
      {/* Search field */}
      <div
        className={`flex items-center gap-2 h-11 sm:h-9 px-3 rounded-lg border bg-slate-50 transition-colors ${
          open ? 'border-blue-500 bg-surface ring-2 ring-blue-100' : 'border-slate-200 hover:bg-surface'
        }`}
      >
        <Search className="w-4 h-4 text-slate-400 flex-shrink-0" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            if (e.target.value.trim()) setHasSearched(true)
            setActiveIndex(0)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="Search the portal"
          aria-label="Search the portal"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-controls={`${searchId}-results`}
          aria-activedescendant={open && flat[activeIndex] ? optionId(flat[activeIndex].id) : undefined}
          className="flex-1 min-w-0 bg-transparent text-base sm:text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('')
              setActiveIndex(0)
              inputRef.current?.focus()
            }}
            aria-label="Clear search"
            className="size-11 sm:size-8 -mr-2 grid place-items-center rounded-md text-slate-500 hover:text-slate-700 flex-shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <kbd className="hidden sm:inline-block text-[10px] font-medium text-slate-500 border border-slate-200 rounded px-1.5 py-0.5 flex-shrink-0">
            Ctrl K
          </kbd>
        )}
      </div>

      {/* Results dropdown — the live status line announces match counts
          so screen readers hear result changes without hunting the list. */}
      {open && (
        <div
          ref={resultsRef}
          id={`${searchId}-results`}
          role="listbox"
          className={surface === 'dialog' ? 'mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-lg border border-line bg-surface' : 'absolute left-0 right-0 mt-2 bg-surface rounded-xl border border-slate-200 shadow-lg shadow-slate-900/5 overflow-hidden z-50 max-h-[min(70vh,calc(100dvh-140px))] overflow-y-auto'}
        >
          <p className="sr-only" role="status" aria-live="polite">
            {flat.length === 0
              ? `No matches for ${query}`
              : `${flat.length} ${flat.length === 1 ? 'result' : 'results'} for ${query}`}
          </p>
          {flat.length === 0 ? (
            <EmptyState compact icon={Search} message={`No matches for \u201C${query}\u201D`} hint="Try a different keyword." />
          ) : (
            <div className="py-2">
              {grouped.map(({ type, items }) => (
                <div key={type}>
                  <p className={`px-4 pt-2 pb-1 ${surface === 'dialog' ? 'text-xs' : 'text-[10px]'} font-semibold uppercase tracking-wider text-slate-500`}>
                    {GROUP_LABELS[type]}
                  </p>
                  {items.map((item) => {
                    const flatIdx = flat.findIndex((f) => f.id === item.id)
                    const isActive = flatIdx === activeIndex
                    const Icon = item.icon
                    return (
                      <button
                        key={item.id}
                        id={optionId(item.id)}
                        type="button"
                        role="option"
                        tabIndex={-1}
                        aria-selected={isActive}
                        onMouseEnter={() => setActiveIndex(flatIdx)}
                        onClick={() => choose(item)}
                        className={`w-full flex items-center gap-3 px-4 py-2 text-left transition-colors ${
                          isActive ? 'bg-blue-50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-md flex items-center justify-center flex-shrink-0 ${
                            isActive ? 'bg-blue-100 text-link-strong' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block text-sm font-medium text-slate-900 ${surface === 'dialog' ? 'break-words' : 'truncate'}`}>
                            {item.label}
                          </span>
                          <span className={`block text-xs text-slate-600 ${surface === 'dialog' ? 'break-words text-pretty' : 'truncate'}`}>{item.hint}</span>
                        </span>
                        {isActive && (
                          <CornerDownLeft className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
