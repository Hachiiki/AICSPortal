'use client'

import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Modal } from '../portal/Modal'

interface Entry {
  id: string
  surface: string
  rule: string
  action: 'allow' | 'flag' | 'reject'
  account: string
  role: string
  reviewPending: boolean
  createdAt: string
}

interface LogPage {
  entries: Entry[]
  next: string | null
}

const dateFormat = new Intl.DateTimeFormat('en-PH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila',
})

export function AdminModerationLog({ onClose }: { onClose: () => void }) {
  const [page, setPage] = useState<LogPage | null>(null)
  const [cursors, setCursors] = useState<string[]>([])
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const closeButton = useRef<HTMLButtonElement>(null)
  const cursor = cursors.at(-1)
  useEffect(() => {
    const controller = new AbortController()
    const url = cursor ? `/api/admin/moderation?before=${encodeURIComponent(cursor)}` : '/api/admin/moderation'
    void fetch(url, { signal: controller.signal }).then(async response => {
      const result = await response.json()
      if (!response.ok || !result.ok) throw new Error('Moderation log unavailable')
      if (!controller.signal.aborted) setPage(result)
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [cursor, attempt])

  function changePage(nextCursors: string[]) {
    closeButton.current?.focus()
    setPage(null)
    setFailed(false)
    setCursors(nextCursors)
  }

  return (
    <Modal title="Moderation decisions" description="Decisions recorded for your campus." onClose={onClose} initialFocusRef={closeButton} mobileScrollable scrollableBody maxWidthClass="max-w-2xl"
      footer={<Button ref={closeButton} variant="outline" className="min-h-11" onClick={onClose}>Close</Button>}>
        <p className="sr-only" role="status">{failed ? 'Moderation decisions unavailable.' : page ? `${page.entries.length} decisions on this page.` : 'Loading moderation decisions.'}</p>
        {failed ? (
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <p role="alert" className="text-sm">Could not load moderation decisions.</p>
            <Button variant="outline" onClick={() => { closeButton.current?.focus(); setFailed(false); setAttempt(count => count + 1) }}>Retry</Button>
          </div>
        ) : !page ? <p className="mt-5 text-sm text-muted-fg" >Loading moderation decisions…</p>
          : !page.entries.length ? <p className="mt-5 text-sm text-muted-fg">No moderation decisions on this page.</p>
            : <ul className="mt-4 divide-y divide-line">
              {page.entries.map(entry => (
                <li key={entry.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm [overflow-wrap:anywhere]">
                  <div className="min-w-0">
                    <p className="font-semibold capitalize">{entry.action === 'flag' ? 'Flagged' : entry.action === 'reject' ? 'Rejected' : 'Allowed'} · {entry.rule.replaceAll('-', ' ')}</p>
                    <p className="text-muted-fg">{entry.account} ({entry.role}) · {entry.surface.replaceAll('-', ' ')}</p>
                    {entry.reviewPending && <p className="text-muted-fg">Review pending</p>}
                  </div>
                  <time className="text-xs text-muted-fg" dateTime={entry.createdAt}>{dateFormat.format(new Date(entry.createdAt))}</time>
                </li>
              ))}
            </ul>}
        {(cursors.length > 0 || page?.next) && <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="outline" disabled={!cursors.length} onClick={() => changePage(cursors.slice(0, -1))}>Newer decisions</Button>
          <Button variant="outline" disabled={!page?.next} onClick={() => { if (page?.next) changePage([...cursors, page.next]) }}>Older decisions</Button>
        </div>}
    </Modal>
  )
}
