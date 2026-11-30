'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import { motion } from 'framer-motion'
import { FolderOpen, FileText, Link2, ExternalLink, BookOpen } from 'lucide-react'
import type { Student } from '@/lib/aics/types'
import { formatMaterialBytes } from '@/lib/aics/material-files'
import { TasksSkeleton } from './Skeleton'
import { EmptyState } from './EmptyState'
import { MaterialViewer } from './MaterialViewer'

// ============================================================
//  MaterialsTab — the "Materials" mini-tab inside Academics.
//  Lists the faculty-posted files + links for the student's own
//  current-term subjects (refs #35). Self-fetching: the list is
//  small and scoped, so it loads on first visit only.
// ============================================================

export interface MaterialItem {
  _id: string
  subjectCode: string
  title: string
  kind: 'link' | 'file'
  url: string
  bytes: number | null
  format: string | null
  uploadedAt: string
  uploadedBy: string
}

const openClass = 'col-start-2 inline-flex min-h-[44px] shrink-0 items-center gap-[6px] justify-self-end student-control rounded-lg border border-slate-200 bg-surface px-[12px] py-1.5 text-xs font-medium hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link-strong sm:min-h-8'

export function MaterialsTab({ student }: { student: Student }) {
  const [materials, setMaterials] = useState<MaterialItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [openMaterial, setOpenMaterial] = useState<MaterialItem | null>(null)
  const openButton = useRef<HTMLButtonElement>(null)
  const materialsHeading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const res = await fetch(`/api/materials?username=${encodeURIComponent(student.username)}`)
        const data = await res.json()
        if (cancelled) return
        if (data.ok) setMaterials(data.materials || [])
        else setError(data.error || 'Failed to load materials.')
      } catch {
        if (!cancelled) setError('Network error. Please try again.')
      }
    }
    load()
    return () => { cancelled = true }
  }, [student.username])

  const currentSubjects = useMemo(() =>
    student.subjects.filter((s) => s.academicYear === student.academicYear && s.semester === student.semester),
  [student.subjects, student.academicYear, student.semester])

  const grouped = useMemo(() => {
    const map = new Map<string, MaterialItem[]>()
    for (const m of materials || []) {
      if (!map.has(m.subjectCode)) map.set(m.subjectCode, [])
      map.get(m.subjectCode)!.push(m)
    }
    return Array.from(map.entries())
  }, [materials])

  if (materials === null && !error) return <TasksSkeleton />
  if (error) return <div className="text-red-600 text-sm">{error}</div>

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="sm:space-y-6">
      <div>
        <h2 ref={materialsHeading} tabIndex={-1} className="sr-only text-lg font-semibold text-slate-900 sm:not-sr-only">Materials</h2>
        <p className="mt-0.5 hidden text-xs text-slate-500 sm:block">Files and links your teachers posted for this term</p>
      </div>

      {grouped.length === 0 ? (
        <div className="student-card bg-surface rounded-xl border border-slate-200 shadow-sm">
          <EmptyState icon={FolderOpen} message="No materials posted yet." hint="When a teacher shares a file or link, it shows up here." />
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map(([subjectCode, items]) => {
            const subject = currentSubjects.find((s) => s.code === subjectCode)
            return (
              <div key={subjectCode} className="student-card bg-surface rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="border-b border-slate-100 px-[16px] py-[16px] sm:px-6 sm:py-4">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
                    <span className="student-course-code font-mono text-xs font-bold text-link-strong">{subjectCode}</span>
                    <h3 className="student-item-title text-sm font-semibold text-slate-900 break-words">{subject?.title || subjectCode}</h3>
                  </div>
                  {subject && <p className="student-text-detail text-xs text-slate-500 mt-0.5">{subject.professor}</p>}
                </div>
                <ul className="divide-y divide-slate-100">
                  {items.map((m) => (
                    <li key={m._id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-[12px] px-[16px] py-[12px] sm:flex sm:items-center sm:px-6 sm:py-3">
                      <span className={`inline-flex shrink-0 items-center gap-[4px] self-center justify-self-start student-badge rounded-md border px-[8px] py-0.5 text-xs font-medium ${m.kind === 'file' ? 'bg-violet-50 text-violet-700 border-violet-200' : 'bg-blue-50 text-link-strong border-blue-200'}`}>
                        {m.kind === 'file' ? <FileText className="size-[12px]" /> : <Link2 className="size-[12px]" />}
                        {m.kind === 'file' ? 'File' : 'Link'}
                      </span>
                      <div className="student-material-description min-w-0 flex-1">
                        <p className="student-item-title text-sm font-medium text-slate-900 break-words">{m.title}</p>
                        <p className="student-text-detail text-xs text-slate-500">
                          {new Date(m.uploadedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                          {formatMaterialBytes(m.bytes) ? ` • ${formatMaterialBytes(m.bytes)}` : ''}
                          {m.format ? ` • ${m.format.toUpperCase()}` : ''}
                        </p>
                      </div>
                      {m.kind === 'file' ? (
                        <button
                          type="button"
                          className={openClass}
                          aria-label={`Open ${m.title}`}
                          aria-haspopup="dialog"
                          onClick={(event) => {
                            openButton.current = event.currentTarget
                            setOpenMaterial(m)
                          }}
                        >
                          <BookOpen className="size-[14px]" aria-hidden="true" /> Open
                        </button>
                      ) : (
                        <a href={m.url} target="_blank" rel="noopener noreferrer" className={openClass} aria-label={`Open ${m.title} in a new tab`}>
                          <ExternalLink className="size-[14px]" aria-hidden="true" /> Open
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      )}
      {openMaterial && (
        <MaterialViewer
          material={openMaterial}
          subjectTitle={currentSubjects.find((subject) => subject.code === openMaterial.subjectCode)?.title}
          close={() => setOpenMaterial(null)}
          restoreFocus={() => (openButton.current?.isConnected ? openButton.current : materialsHeading.current)?.focus({ preventScroll: true })}
        />
      )}
    </motion.div>
  )
}
