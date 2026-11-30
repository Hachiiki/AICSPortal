'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Download,
  GraduationCap,
  Loader2,
  RotateCcw,
  Search,
  Stamp,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
import { getInitials } from '@/lib/aics/format'
import { StaffOnboardingVisit } from '@/components/onboarding/StudentOnboarding'
import { PortalShell } from '../portal/PortalShell'
import { SelectMenu } from '../ui/select-menu'
import type { AdminPageProps } from './admin-props'

// ============================================================
//  Admin People — every student, faculty, and admin account
//  across ALL branches (read-only directory).
//
//  GET /api/admin/people. Search, role/branch filters, sortable
//  name/username columns, 25-per-page pager (My Students pattern).
//  Export CSV downloads the current filtered roster (all pages) as
//  a spreadsheet — same client-side Blob pattern as the faculty
//  Previous Records export.
// ============================================================

interface Person {
  username: string
  fullName: string
  role: 'student' | 'faculty' | 'admin' | string
  branch: string
  branchName: string
  studentNumber: string
  programShort: string
  program: string
  yearLevel: string
  section: string
  enrollmentStatus: string
  email: string
  gpa: string
  deanLister: boolean
  photoUrl?: string
}

interface PeopleResponse {
  people: Person[]
  branches: { branch: string; branchName: string }[]
  counts: { total: number; students: number; faculty: number; admins: number }
}

type RoleFilter = 'all' | 'student' | 'faculty' | 'admin'
type SortKey = 'name' | 'username'
type SortDir = 'asc' | 'desc'

const PAGE_SIZE = 25
const SORT_OPTIONS = [
  { value: 'name:asc', label: 'Name A–Z' },
  { value: 'name:desc', label: 'Name Z–A' },
  { value: 'username:asc', label: 'Username A–Z' },
  { value: 'username:desc', label: 'Username Z–A' },
] as const

const ROLE_BADGES: Record<string, string> = {
  student: 'bg-blue-50 text-link-strong border-blue-200',
  faculty: 'bg-violet-50 text-violet-700 border-violet-200',
  admin: 'bg-amber-50 text-amber-700 border-amber-200',
}

function RoleBadge({ role }: { role: string }) {
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${ROLE_BADGES[role] ?? 'bg-slate-100 text-slate-600 border-slate-200'}`}>
      {role.charAt(0).toUpperCase() + role.slice(1)}
    </span>
  )
}

function StatusPill({ status }: { status: string }) {
  if (!status) return <span className="text-xs text-slate-500">—</span>
  const tone =
    status === 'Enrolled' || status === 'Active'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : status === 'Dropped' || status === 'Transferred'
        ? 'bg-red-50 text-red-700 border-red-200'
        : 'bg-slate-100 text-slate-600 border-slate-200'
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${tone}`}>
      {status}
    </span>
  )
}

function PersonAvatar({ person }: { person: Person }) {
  return (
    <span className="w-8 h-8 rounded-full bg-[#153357] text-white flex items-center justify-center text-xs font-bold flex-shrink-0 overflow-hidden">
      {person.photoUrl ? (
        <img src={person.photoUrl} loading="lazy" decoding="async" alt="" className="w-full h-full object-cover" />
      ) : (
        getInitials(person.fullName)
      )}
    </span>
  )
}

export function AdminPeoplePage({ student, onNavigate, onLogout, events, professors, tasks, inbox }: AdminPageProps) {
  const [data, setData] = useState<PeopleResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all')
  const [branchFilter, setBranchFilter] = useState<'all' | string>('all')
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('name')
  const [sortDir, setSortDir] = useState<SortDir>('asc')
  const [page, setPage] = useState(0)

  const fetchPeople = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/people')
      const json = await res.json()
      if (json.ok) setData({ people: json.people, branches: json.branches, counts: json.counts })
      else setError(json.error || 'Failed to load directory.')
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchPeople()
  }, [fetchPeople])

  useEffect(() => {
    if (query === debouncedQuery) return
    const timeout = window.setTimeout(() => {
      setDebouncedQuery(query)
      setPage(0)
    }, 180)
    return () => window.clearTimeout(timeout)
  }, [query, debouncedQuery])

  // Filter + sort the roster. Page resets whenever any filter or the
  // sort changes so the pager never points past the last page.
  const filtered = useMemo(() => {
    if (!data) return []
    const q = debouncedQuery.trim().toLowerCase()
    const rows = data.people
      .filter((p) => (roleFilter === 'all' ? true : p.role === roleFilter))
      .filter((p) => (branchFilter === 'all' ? true : p.branch === branchFilter))
      .filter((p) => {
        if (!q) return true
        return [p.fullName, p.username, p.email, p.studentNumber, p.programShort, p.section]
          .some((v) => v.toLowerCase().includes(q))
      })
    rows.sort((a, b) => {
      const cmp =
        sortKey === 'name'
          ? a.fullName.localeCompare(b.fullName)
          : a.username.localeCompare(b.username)
      return sortDir === 'asc' ? cmp : -cmp
    })
    return rows
  }, [data, roleFilter, branchFilter, debouncedQuery, sortKey, sortDir])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount - 1)
  const pageRows = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE)
  const sortOrder = `${sortKey}:${sortDir}` as const
  const sortLabel = SORT_OPTIONS.find(option => option.value === sortOrder)?.label

  const toggleSort = (key: SortKey) => {
    setPage(0)
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  // CSV export of everything the current filters show (all pages,
  // not just the visible one). Every cell is quoted and escaped so
  // commas/quotes/newlines in names or emails can never break a row;
  // the BOM makes Excel sniff the file as UTF-8 (Filipino names can
  // carry ñ). Passwords never reach this page — the API projects them
  // out — so they can never reach the export either.
  const handleExportCsv = () => {
    if (filtered.length === 0) {
      toast.info('No accounts match your filters.')
      return
    }
    // PII disclosure gate: the CSV carries personal data (names, student
    // numbers, emails, GPA, dean's-lister status). Confirm intent before
    // the file ever leaves the browser, per the privacy policy's staff
    // access rules.
    const confirmed = window.confirm(
      `Export ${filtered.length} account(s) as CSV?\n\n` +
        'The file includes personal data: names, usernames, student numbers, emails, GPA, and dean\'s-lister status.\n\n' +
        'Export only what you need for a legitimate school purpose, and store or share the file confidentially.'
    )
    if (!confirmed) return
    const cell = (v: string) =>
      `"${String(v ?? '').replace(/"/g, '""').replace(/[\r\n]+/g, ' ')}"`
    const header = ['Name', 'Username', 'Role', 'Branch', 'Student #', 'Program', 'Year Level', 'Section', 'Status', 'Email', 'GPA', "Dean's Lister"]
    const rows: string[] = [header.map(cell).join(',')]
    for (const p of filtered) {
      const isStudent = p.role === 'student'
      const status = isStudent ? p.enrollmentStatus : p.role === 'faculty' ? 'Active' : ''
      rows.push(
        [
          cell(p.fullName),
          cell(p.username),
          cell(p.role),
          cell(p.branchName),
          cell(p.studentNumber),
          cell(isStudent ? p.program : ''),
          cell(isStudent ? p.yearLevel : ''),
          cell(isStudent ? p.section : ''),
          cell(status),
          cell(p.email),
          cell(isStudent ? p.gpa : ''),
          cell(p.deanLister ? 'Yes' : 'No'),
        ].join(',')
      )
    }
    const blob = new Blob(['\ufeff' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `people-directory-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    toast.success(`Exported ${filtered.length} rows.`)
  }

  const SortHeader = ({ label, sort, className = '' }: { label: string; sort: SortKey; className?: string }) => (
    <th
      role="columnheader"
      scope="col"
      aria-label={label}
      aria-sort={sortKey === sort ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`bg-slate-50 px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 ${className}`}
    >
      <button
        type="button"
        onClick={() => toggleSort(sort)}
        className="inline-flex items-center gap-1 hover:text-slate-700"
        aria-label={`Sort by ${label}`}
      >
        {label}
        {sortKey === sort ? (
          sortDir === 'asc' ? <ChevronUp className="w-3 h-3" aria-hidden /> : <ChevronDown className="w-3 h-3" aria-hidden />
        ) : null}
      </button>
    </th>
  )

  return (
    <PortalShell
      student={student}
      active="admin-people"
      onNavigate={onNavigate}
      onLogout={onLogout}
      events={events}
      professors={professors}
      tasks={tasks}
      inbox={inbox}
    >
      <main className="admin-page space-y-5 px-4 py-6 sm:space-y-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="admin-page-header flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 data-tour="admin-directory" className="admin-page-title text-2xl font-bold tracking-tight text-balance text-slate-900">Students &amp; Faculty</h1>
            <StaffOnboardingVisit dimension="directory" />
            <p className="text-sm text-slate-500 mt-1">
              Every account across every branch — read-only directory for lookups and audits.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={query !== debouncedQuery}
            title="Downloads every account matching the current filters as a CSV spreadsheet"
            className="px-3 py-2 rounded-lg border border-slate-200 bg-surface text-sm font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-2 disabled:opacity-50"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>

        {loading ? (
          <div className="bg-surface rounded-xl border border-slate-200 shadow-sm px-6 py-12 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-slate-400 mx-auto mb-3" />
            <p className="text-sm text-slate-500">Loading directory...</p>
          </div>
        ) : error || !data ? (
          <div className="bg-surface rounded-xl border border-red-200 shadow-sm px-6 py-10 text-center">
            <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-3">
              <AlertTriangle className="w-6 h-6 text-red-500" />
            </div>
            <p className="text-sm text-red-600 font-medium mb-1">{error || 'Something went wrong.'}</p>
            <button type="button" onClick={fetchPeople} className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#153357] text-white text-sm font-semibold hover:bg-[#0f2744]">
              <RotateCcw className="w-4 h-4" /> Try again
            </button>
          </div>
        ) : (
          <>
            {/* Role filter chips with counts */}
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              {(
                [
                  { key: 'all', label: 'Everyone', count: data.counts.total, icon: Users },
                  { key: 'student', label: 'Students', count: data.counts.students, icon: GraduationCap },
                  { key: 'faculty', label: 'Faculty', count: data.counts.faculty, icon: Users },
                  { key: 'admin', label: 'Admins', count: data.counts.admins, icon: Stamp },
                ] as const
              ).map(({ key, label, count, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => { setRoleFilter(key as RoleFilter); setPage(0) }}
                  aria-pressed={roleFilter === key}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                    roleFilter === key
                      ? 'bg-[#153357] text-white border-[#153357]'
                      : 'bg-surface text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                  {/* Stage 2C: constant accent on the brand-constant navy chip —
                      the chip bg is the #153357 literal that never re-themes,
                      so the count keeps the light blue-200 value in BOTH
                      themes: light keeps the v4 token (an oklch value — NOT
                      #bfdbfe; swapping the class would move light pixels),
                      dark overrides with the light literal so it does not
                      follow the bridged dark blue-200 (1.5:1 on the navy). */}
                  <span className={`tabular-nums ${roleFilter === key ? 'text-blue-200 dark:text-[#bfdbfe]' : 'text-slate-500'}`}>{count}</span>
                </button>
              ))}
            </div>

            {/* Search + branch filter */}
            <div className="admin-filters flex flex-wrap gap-2">
              <div className="relative col-span-2 min-w-0 flex-1 sm:min-w-[220px] sm:max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Name, username, email, or ID"
                  aria-label="Search directory"
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-surface text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 max-sm:h-11"
                />
              </div>
              <SelectMenu
                aria-label="Filter by branch"
                value={branchFilter}
                onChange={(branch) => { setBranchFilter(branch); setPage(0) }}
                buttonClassName="w-auto"
                options={[
                  { value: 'all', label: 'All branches' },
                  ...data.branches.map((b) => ({ value: b.branch, label: b.branchName })),
                ]}
              />
              <SelectMenu
                aria-label={sortLabel ? `Sort directory, ${sortLabel}` : 'Sort directory'}
                className="sm:hidden"
                value={sortOrder}
                onChange={(sort) => {
                  const [key, direction] = sort.split(':') as [SortKey, SortDir]
                  setSortKey(key)
                  setSortDir(direction)
                  setPage(0)
                }}
                options={SORT_OPTIONS}
              />
            </div>

            {/* Directory table */}
            <div className="bg-surface admin-table-card rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="admin-table-scroll overflow-x-auto">
                <table role="table" aria-label="Directory results" className="admin-table w-full text-sm min-w-[880px]">
                  <thead role="rowgroup" className="sticky top-0 z-10">
                    <tr role="row" className="bg-slate-50 border-b border-slate-100">
                      <SortHeader label="Name" sort="name" />
                      <SortHeader label="Username" sort="username" />
                      <th role="columnheader" scope="col" className="bg-slate-50 px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Role</th>
                      <th role="columnheader" scope="col" className="bg-slate-50 px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Branch</th>
                      <th role="columnheader" scope="col" className="bg-slate-50 px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Program</th>
                      <th role="columnheader" scope="col" className="bg-slate-50 px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Year &amp; Section</th>
                      <th role="columnheader" scope="col" className="bg-slate-50 px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Status</th>
                      <th role="columnheader" scope="col" className="bg-slate-50 px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Email</th>
                    </tr>
                  </thead>
                  <tbody role="rowgroup">
                    {pageRows.length === 0 ? (
                      <tr role="row">
                        <td role="cell" colSpan={8} className="admin-cell-wide px-4 py-10 text-center text-sm text-slate-500">
                          No accounts match your filters.
                        </td>
                      </tr>
                    ) : (
                      pageRows.map((p) => (
                        <tr role="row" key={`${p.branch}/${p.username}`} className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50/60">
                          <td role="cell" className="admin-cell-title px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <PersonAvatar person={p} />
                              <div className="min-w-0">
                                <p className="font-medium text-slate-800 truncate">{p.fullName}</p>
                                {p.studentNumber ? <p className="text-[11px] text-slate-500 tabular-nums">{p.studentNumber}</p> : null}
                              </div>
                            </div>
                          </td>
                          <td role="cell" className="px-4 py-3 font-mono text-xs text-slate-600">
                            <span className="admin-cell-label" aria-hidden="true">Username</span>
                            {p.username}</td>
                          <td role="cell" className="px-4 py-3">
                            <span className="admin-cell-label" aria-hidden="true">Role</span>
                            <RoleBadge role={p.role} />
                          </td>
                          <td role="cell" className="px-4 py-3 text-slate-600 whitespace-nowrap">
                            <span className="admin-cell-label" aria-hidden="true">Branch</span>
                            {p.branchName}</td>
                          <td role="cell" className="px-4 py-3 text-slate-600 whitespace-nowrap">
                            <span className="admin-cell-label" aria-hidden="true">Program</span>
                            {p.role === 'student' ? p.programShort || '—' : '—'}
                          </td>
                          <td role="cell" className="px-4 py-3 text-slate-600 whitespace-nowrap">
                            <span className="admin-cell-label" aria-hidden="true">Year and section</span>
                            {p.role === 'student' ? [p.yearLevel, p.section].filter(Boolean).join(' · ') || '—' : '—'}
                          </td>
                          <td role="cell" className="px-4 py-3">
                            <span className="admin-cell-label" aria-hidden="true">Status</span>
                            <StatusPill status={p.role === 'student' ? p.enrollmentStatus : p.role === 'faculty' ? 'Active' : ''} />
                          </td>
                          <td role="cell" className="admin-cell-wide px-4 py-3 text-slate-600">
                            <span className="admin-cell-label" aria-hidden="true">Email</span>
                            {p.email || '—'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pager */}
              {filtered.length > PAGE_SIZE ? (
                <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <p className="text-xs text-slate-500 tabular-nums">
                    {safePage * PAGE_SIZE + 1}–{Math.min((safePage + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      disabled={safePage === 0}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-surface text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <span className="text-xs text-slate-500 tabular-nums px-1">
                      {safePage + 1} / {pageCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                      disabled={safePage >= pageCount - 1}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-surface text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </>
        )}
      </main>
    </PortalShell>
  )
}
