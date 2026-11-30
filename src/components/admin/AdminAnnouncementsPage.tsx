'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Loader2,
  Megaphone,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  ANNOUNCEMENT_IMAGE_ALT_MAX_LENGTH,
  ANNOUNCEMENT_IMAGE_MAX_BYTES,
  ANNOUNCEMENT_IMAGE_TYPES,
  ANNOUNCEMENT_STYLES,
  announcementImageUrl,
  type Announcement,
  type AnnouncementCategory,
  type AnnouncementPriority,
} from '@/lib/aics/announcements'
import { Modal } from '../portal/Modal'
import { AdminModerationLog } from './AdminModerationLog'
import { StaffOnboardingVisit } from '@/components/onboarding/StudentOnboarding'
import { PortalShell } from '../portal/PortalShell'
import { EmptyState } from '../portal/EmptyState'
import { SelectMenu } from '../ui/select-menu'
import type { AdminPageProps } from './admin-props'

// ============================================================
//  Admin Announcements — post, edit, remove deck announcements
//
//  GET /api/announcements?all=1 (admin) lists every post in the
//  branch including expired ones; PATCH edits, DELETE removes one
//  post and its read markers, POST /api/announcements/bulk-delete
//  removes the checkbox selection the same way. Faculty keep using
//  section notifications instead — they never land in this deck.
// ============================================================

const CATEGORIES: AnnouncementCategory[] = ['academic', 'deadline', 'campus', 'holiday', 'general']
type ExpiryFilter = 'all' | 'active' | 'expired'

const CATEGORY_FILTER_OPTIONS = [
  { value: 'all' as const, label: 'All categories' },
  ...CATEGORIES.map((c) => ({ value: c, label: ANNOUNCEMENT_STYLES[c].label })),
]

const EXPIRY_FILTER_OPTIONS: { value: ExpiryFilter; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'active', label: 'Active only' },
  { value: 'expired', label: 'Expired only' },
]

const PRIORITY_OPTIONS = [
  { value: 'normal' as AnnouncementPriority, label: 'Normal' },
  { value: 'urgent' as AnnouncementPriority, label: 'Urgent' },
]

interface AnnouncementForm {
  title: string
  body: string
  category: AnnouncementCategory
  priority: AnnouncementPriority
  expiryDate: string // yyyy-mm-dd, '' = no expiry
}

const EMPTY_FORM: AnnouncementForm = { title: '', body: '', category: 'general', priority: 'normal', expiryDate: '' }

function formatDate(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function toDateInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function isExpired(a: Announcement): boolean {
  if (!a.expiryDate) return false
  const d = new Date(a.expiryDate)
  return !isNaN(d.getTime()) && d.getTime() < Date.now()
}

const inputClass =
  'w-full h-10 px-3 rounded-lg border border-slate-200 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100'

export function AdminAnnouncementsPage({ student, onNavigate, onLogout, events, professors, tasks, inbox }: AdminPageProps) {
  const [showModerationLog, setShowModerationLog] = useState(false)
  const [list, setList] = useState<Announcement[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [categoryFilter, setCategoryFilter] = useState<'all' | AnnouncementCategory>('all')
  const [expiryFilter, setExpiryFilter] = useState<ExpiryFilter>('all')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Announcement | null>(null)
  const [form, setForm] = useState<AnnouncementForm>(EMPTY_FORM)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imageAlt, setImageAlt] = useState('')
  const [removeImage, setRemoveImage] = useState(false)
  const [saving, setSaving] = useState(false)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  // Bulk selection (checkbox column). `selected` is the raw checkbox
  // state; everything downstream uses `effectiveSelected`, which is
  // intersected with the filtered view during render — so the bulk
  // bar can never target rows the admin cannot currently see (after
  // deletes, refetches, or filter changes) without an effect.
  const [selected, setSelected] = useState<Set<string>>(new Set())
  // The armed "Confirm delete" click: remembers which selection it
  // was armed against. Derived `bulkConfirming` goes false the moment
  // the selection changes, so the armed state is never stale.
  const [armedSelection, setArmedSelection] = useState<Set<string> | null>(null)
  const [bulkDeleting, setBulkDeleting] = useState(false)

  const fetchList = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/announcements?username=${encodeURIComponent(student.username)}&all=1`)
      const data = await res.json()
      if (data.ok) setList(data.announcements || [])
      else setError(data.error || 'Failed to load announcements.')
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setLoading(false)
    }
  }, [student.username])

  useEffect(() => {
    fetchList()
  }, [fetchList])

  const filtered = useMemo(
    () =>
      list
        .filter((a) => (categoryFilter === 'all' ? true : a.category === categoryFilter))
        .filter((a) => {
          if (expiryFilter === 'all') return true
          return expiryFilter === 'expired' ? isExpired(a) : !isExpired(a)
        }),
    [list, categoryFilter, expiryFilter]
  )

  // Derived selection (see state comment above): only ids still
  // visible in the current filtered view count as selected.
  const visibleIds = useMemo(() => new Set(filtered.map((a) => a._id)), [filtered])
  const effectiveSelected = useMemo(() => {
    if (selected.size === 0) return selected
    const next = new Set([...selected].filter((id) => visibleIds.has(id)))
    return next
  }, [selected, visibleIds])

  const selectionEquals = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((id) => b.has(id))
  const bulkConfirming = armedSelection !== null && selectionEquals(armedSelection, effectiveSelected)

  const toggleSelected = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const allVisibleSelected = filtered.length > 0 && filtered.every((a) => effectiveSelected.has(a._id))
  const someVisibleSelected = filtered.some((a) => effectiveSelected.has(a._id)) && !allVisibleSelected

  const toggleSelectAll = () => {
    setSelected((prev) => {
      if (filtered.length > 0 && filtered.every((a) => prev.has(a._id))) return new Set()
      return new Set(filtered.map((a) => a._id))
    })
  }

  // Header checkbox needs the DOM-only `indeterminate` flag, which
  // React does not control — set it through a ref callback.
  const headerCheckboxRef = useCallback(
    (el: HTMLInputElement | null) => {
      if (el) el.indeterminate = someVisibleSelected
    },
    [someVisibleSelected]
  )

  const handleBulkDelete = async () => {
    if (effectiveSelected.size === 0) return
    if (!bulkConfirming) {
      setArmedSelection(new Set(effectiveSelected))
      return
    }
    setArmedSelection(null)
    setBulkDeleting(true)
    try {
      const res = await fetch('/api/announcements/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: [...effectiveSelected] }),
      })
      const data = await res.json()
      if (data.ok) {
        toast.success(data.message || 'Announcements deleted.')
        setSelected(new Set())
        fetchList()
      } else {
        toast.error(data.error || 'Failed to delete announcements.')
      }
    } catch {
      toast.error('Network error. Please try again.')
    } finally {
      setBulkDeleting(false)
    }
  }

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setImageFile(null)
    setImageAlt('')
    setRemoveImage(false)
    setModalOpen(true)
  }

  const openEdit = (a: Announcement) => {
    setEditing(a)
    setImageFile(null)
    setImageAlt('')
    setRemoveImage(false)
    setForm({
      title: a.title,
      body: a.body,
      category: a.category,
      priority: a.priority,
      expiryDate: toDateInput(a.expiryDate),
    })
    setModalOpen(true)
  }

  const handleSave = async () => {
    if (!form.title.trim()) {
      toast.error('Title is required.')
      return
    }
    if (!form.body.trim()) {
      toast.error('Body is required.')
      return
    }
    setSaving(true)
    try {
      const body: Record<string, unknown> = {
        title: form.title.trim(),
        body: form.body.trim(),
        category: form.category,
        priority: form.priority,
        expiryDate: form.expiryDate || null,
      }
      const method = editing ? 'PATCH' : 'POST'
      const fields = editing ? { id: editing._id, ...body } : body
      let res: Response
      if (imageFile || removeImage) {
        const attachment = new FormData()
        attachment.set('announcement', JSON.stringify(fields))
        if (imageFile) {
          attachment.set('image', imageFile)
          attachment.set('imageAlt', imageAlt.trim())
        } else {
          attachment.set('removeImage', '1')
        }
        res = await fetch('/api/announcements/image', { method, body: attachment })
      } else {
        res = await fetch('/api/announcements', {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(editing ? fields : {
            ...fields, branch: student.branch || 'commonwealth', performedBy: student.username,
          }),
        })
      }
      const data = await res.json()
      if (data.ok) {
        toast.success(data.message || (editing ? 'Announcement updated.' : 'Announcement posted.'))
        setModalOpen(false)
        fetchList()
      } else {
        toast.error(data.error || 'Failed to save announcement.')
      }
    } catch {
      toast.error('Network error. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (a: Announcement) => {
    if (confirmId !== a._id) {
      setConfirmId(a._id)
      return
    }
    setConfirmId(null)
    setDeletingId(a._id)
    try {
      const res = await fetch(`/api/announcements?id=${encodeURIComponent(a._id)}`, { method: 'DELETE' })
      const data = await res.json()
      if (data.ok) {
        toast.success(data.message || 'Announcement deleted.')
        fetchList()
      } else {
        toast.error(data.error || 'Failed to delete announcement.')
      }
    } catch {
      toast.error('Network error. Please try again.')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <PortalShell
      student={student}
      active="admin-announcements"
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
            <h1 data-tour="admin-announcements" className="admin-page-title text-2xl font-bold tracking-tight text-balance text-slate-900">Announcements</h1>
            <StaffOnboardingVisit dimension="announcements" />
            <p className="text-sm text-slate-500 mt-1">
              Deck posts for this branch, including expired ones. Faculty reach sections through notifications instead.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="min-h-11 rounded-lg px-3 text-sm font-semibold text-link underline-offset-4 hover:underline" onClick={() => setShowModerationLog(true)}>
              Moderation log
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[#153357] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0f2744]"
            >
              <Plus className="w-4 h-4" /> Post announcement
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="admin-filters flex flex-wrap gap-2">
          <SelectMenu
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={setCategoryFilter}
            buttonClassName="w-auto"
            options={CATEGORY_FILTER_OPTIONS}
          />
          <SelectMenu
            aria-label="Filter by expiry"
            value={expiryFilter}
            onChange={setExpiryFilter}
            buttonClassName="w-auto"
            options={EXPIRY_FILTER_OPTIONS}
          />
        </div>

        {/* Bulk-selection bar — only appears once rows are checked.
            Two-click confirm, same shape as the per-row delete. */}
        {!loading && !error && effectiveSelected.size > 0 ? (
          <div
            className="flex flex-wrap items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5"
            role="toolbar"
            aria-label="Bulk actions"
          >
            <p className="text-sm font-semibold text-slate-800">
              {effectiveSelected.size} selected
              {allVisibleSelected && filtered.length > 0 ? <span className="font-normal text-slate-500"> (all shown)</span> : null}
            </p>
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                disabled={bulkDeleting}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-surface text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
              >
                <X className="w-3.5 h-3.5" /> Clear
              </button>
              <button
                type="button"
                onClick={handleBulkDelete}
                disabled={bulkDeleting}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-60 ${
                  bulkConfirming
                    ? 'bg-red-600 text-white hover:bg-red-700 dark:hover:bg-red-500'
                    : 'border border-red-200 bg-surface text-red-700 hover:bg-red-50'
                }`}
              >
                {bulkDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : bulkConfirming ? <Check className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
                {bulkDeleting ? 'Deleting...' : bulkConfirming ? 'Confirm delete' : 'Delete selected'}
              </button>
            </div>
          </div>
        ) : null}

        {loading ? (
          <div className="bg-surface rounded-xl border border-slate-200 shadow-sm px-6 py-12 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-slate-400 mx-auto mb-3" />
            <p className="text-sm text-slate-500">Loading announcements...</p>
          </div>
        ) : error ? (
          <div className="bg-surface rounded-xl border border-red-200 shadow-sm px-6 py-10 text-center">
            <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-3">
              <AlertTriangle className="w-6 h-6 text-red-500" />
            </div>
            <p className="text-sm text-red-600 font-medium mb-1">{error}</p>
            <button type="button" onClick={fetchList} className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#153357] text-white text-sm font-semibold hover:bg-[#0f2744]">
              <RotateCcw className="w-4 h-4" /> Try again
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-surface rounded-xl border border-slate-200 shadow-sm">
            <EmptyState icon={Megaphone} message="No announcements match" hint="Adjust the filters or post a new announcement." />
          </div>
        ) : (
          <div className={`admin-table-card bg-surface rounded-xl border border-slate-200 shadow-sm overflow-hidden ${bulkDeleting ? 'pointer-events-none opacity-60' : ''}`}>
            <div className="admin-table-scroll overflow-x-auto">
              <table role="table" aria-label="Announcements" className="admin-table w-full text-sm min-w-[760px]">
                <thead role="rowgroup" className="admin-table-selection sticky top-0 z-10">
                  <tr role="row" className="bg-slate-50 border-b border-slate-100">
                    <th role="columnheader" scope="col" className="bg-slate-50 px-4 py-2.5 w-10">
                      <label className="admin-checkbox">
                        <input
                          ref={headerCheckboxRef}
                          type="checkbox"
                          checked={allVisibleSelected}
                          onChange={toggleSelectAll}
                          disabled={filtered.length === 0}
                          aria-label="Select all listed announcements"
                          className="size-4 shrink-0 cursor-pointer accent-[#153357]"
                        />
                        <span className="text-sm font-medium text-slate-700 sm:hidden">Select all shown</span>
                      </label>
                    </th>
                    <th role="columnheader" scope="col" className="bg-slate-50 px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Posted</th>
                    <th role="columnheader" scope="col" className="bg-slate-50 px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Announcement</th>
                    <th role="columnheader" scope="col" className="bg-slate-50 px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Category</th>
                    <th role="columnheader" scope="col" className="bg-slate-50 px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Expiry</th>
                    <th role="columnheader" scope="col" className="bg-slate-50 px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-500">Actions</th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {filtered.map((a) => {
                    const style = ANNOUNCEMENT_STYLES[a.category] ?? ANNOUNCEMENT_STYLES.general
                    const confirming = confirmId === a._id
                    const deleting = deletingId === a._id
                    const expired = isExpired(a)
                    return (
                      <tr role="row" key={a._id} className={`border-b border-slate-100 last:border-b-0 hover:bg-slate-50/60 ${expired ? 'opacity-60' : ''} ${effectiveSelected.has(a._id) ? 'bg-blue-50/50' : ''}`}>
                        <td role="cell" className="admin-cell-select px-4 py-3">
                          <label className="admin-checkbox">
                            <input
                              type="checkbox"
                              checked={effectiveSelected.has(a._id)}
                              onChange={() => toggleSelected(a._id)}
                              aria-label={`Select "${a.title}"`}
                              className="size-4 cursor-pointer accent-[#153357]"
                            />
                          </label>
                        </td>
                        <td role="cell" className="px-4 py-3 whitespace-nowrap">
                          <span className="admin-cell-label" aria-hidden="true">Posted</span>
                          <p className="font-medium text-slate-800 tabular-nums">{formatDate(a.postedDate)}</p>
                          <p className="text-xs text-slate-500">{a.author}</p>
                        </td>
                        <td role="cell" className="admin-cell-title px-4 py-3 min-w-[280px]">
                          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                            {a.priority === 'urgent' ? (
                              <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border bg-red-50 text-red-700 border-red-200 flex-shrink-0">Urgent</span>
                            ) : null}
                            <p className="font-medium text-slate-800">{a.title}</p>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 line-clamp-2 max-w-md">{a.body}</p>
                        </td>
                        <td role="cell" className="px-4 py-3">
                          <span className="admin-cell-label" aria-hidden="true">Category</span>
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${style.pill}`}>
                            {style.label}
                          </span>
                        </td>
                        <td role="cell" className="admin-cell-wide px-4 py-3 whitespace-nowrap">
                          <span className="admin-cell-label" aria-hidden="true">Expiry</span>
                          {expired ? (
                            <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border bg-slate-100 text-slate-500 border-slate-200">
                              Expired
                            </span>
                          ) : a.expiryDate ? (
                            <span className="text-xs text-slate-600 tabular-nums">until {formatDate(a.expiryDate)}</span>
                          ) : (
                            <span className="text-xs text-slate-500">No expiry</span>
                          )}
                        </td>
                        <td role="cell" className="admin-cell-actions px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEdit(a)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(a)}
                            disabled={deleting}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-60 ${
                              confirming ? 'bg-red-600 text-white hover:bg-red-700 dark:hover:bg-red-500' : 'text-red-700 hover:bg-red-50'
                            }`}
                          >
                            {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : confirming ? <Check className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
                            {deleting ? 'Deleting...' : confirming ? 'Confirm' : 'Delete'}
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {modalOpen && (
        <Modal
          mobileScrollable
          title={editing ? 'Edit announcement' : 'Post announcement'}
          description={editing ? 'Students see the update on their next dashboard load. Read/dismiss markers persist.' : 'Posts render in the announcement deck for every student in this branch.'}
          onClose={() => { if (!saving) setModalOpen(false) }}
          maxWidthClass="max-w-xl"
          footer={
            <>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={saving}
                className="px-4 py-2 rounded-lg border border-slate-200 bg-surface text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#153357] text-white text-sm font-semibold hover:bg-[#0f2744] disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {editing ? 'Save changes' : 'Post'}
              </button>
            </>
          }
        >
          <div className="space-y-3">
            <div>
              <label htmlFor="ann-title" className="block text-xs font-semibold text-slate-600 mb-1">
                Title
              </label>
              <input
                id="ann-title"
                type="text"
                value={form.title}
                maxLength={120}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g. Enrollment deadline extended"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="ann-body" className="block text-xs font-semibold text-slate-600 mb-1">
                Body
              </label>
              <textarea
                id="ann-body"
                value={form.body}
                maxLength={2000}
                rows={4}
                onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
                placeholder="What students should know"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 resize-y"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="ann-image" className="block text-xs font-semibold text-slate-600">
                Image <span className="font-normal">(optional)</span>
              </label>
              {editing?.image && !imageFile && (
                <div className="flex items-center gap-3">
                  {!removeImage && (
                    <img src={announcementImageUrl(editing._id)} loading="lazy" decoding="async" alt={editing.image.alt} className="h-16 max-w-28 rounded-md object-contain" />
                  )}
                  <button type="button" disabled={saving} onClick={() => setRemoveImage(!removeImage)} className="min-h-11 text-sm font-medium text-link hover:underline">
                    {removeImage ? 'Keep current image' : 'Remove current image'}
                  </button>
                </div>
              )}
              <p id="ann-image-hint" className="text-xs text-slate-500">JPG, PNG, or WebP. Up to 2 MB.</p>
              <input
                id="ann-image"
                type="file"
                accept={ANNOUNCEMENT_IMAGE_TYPES.join(',')}
                aria-describedby="ann-image-hint"
                disabled={saving}
                className="block w-full rounded-md border border-slate-200 p-2 text-sm"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0] ?? null
                  if (file && file.size > ANNOUNCEMENT_IMAGE_MAX_BYTES) {
                    event.currentTarget.value = ''
                    setImageFile(null)
                    toast.error('The image must be 2 MB or smaller.')
                    return
                  }
                  setImageFile(file)
                  if (file) setRemoveImage(false)
                }}
              />
              {imageFile && (
                <div>
                  <label htmlFor="ann-image-alt" className="mb-1 block text-xs font-semibold text-slate-600">
                    Image description <span className="font-normal">(optional)</span>
                  </label>
                  <input
                    id="ann-image-alt"
                    value={imageAlt}
                    maxLength={ANNOUNCEMENT_IMAGE_ALT_MAX_LENGTH}
                    onChange={(event) => setImageAlt(event.target.value)}
                    disabled={saving}
                    className={inputClass}
                  />
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ann-category" className="block text-xs font-semibold text-slate-600 mb-1">
                  Category
                </label>
                <SelectMenu
                  id="ann-category"
                  aria-label="Category"
                  value={form.category}
                  onChange={(v) => setForm((f) => ({ ...f, category: v }))}
                  options={CATEGORIES.map((c) => ({ value: c, label: ANNOUNCEMENT_STYLES[c].label }))}
                />
              </div>
              <div>
                <label htmlFor="ann-priority" className="block text-xs font-semibold text-slate-600 mb-1">
                  Priority
                </label>
                <SelectMenu
                  id="ann-priority"
                  aria-label="Priority"
                  value={form.priority}
                  onChange={(v) => setForm((f) => ({ ...f, priority: v }))}
                  options={PRIORITY_OPTIONS}
                />
              </div>
            </div>
            <div>
              <label htmlFor="ann-expiry" className="block text-xs font-semibold text-slate-600 mb-1">
                Expiry date <span className="font-normal text-slate-500">(optional, hidden from the deck after this date)</span>
              </label>
              <input
                id="ann-expiry"
                type="date"
                value={form.expiryDate}
                onChange={(e) => setForm((f) => ({ ...f, expiryDate: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>
        </Modal>
      )}
      {showModerationLog && <AdminModerationLog onClose={() => setShowModerationLog(false)} />}
    </PortalShell>
  )
}
