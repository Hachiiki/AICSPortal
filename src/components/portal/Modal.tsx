'use client'

import { useEffect, useEffectEvent, useId, useRef, type ReactNode } from 'react'

interface ModalProps {
  title: ReactNode
  description?: ReactNode
  /** Extra header content rendered below the description (e.g. scope summaries). */
  headerExtra?: ReactNode
  onClose: () => void
  children: ReactNode
  footer: ReactNode
  /** Width cap for the panel. Defaults to max-w-lg. */
  maxWidthClass?: string
  /** Element to receive initial focus. Falls back to the first focusable control. */
  initialFocusRef?: { current: HTMLElement | null }
  /** Keep the header and actions visible while long forms scroll on phones. */
  mobileScrollable?: boolean
  /** Keep the title and actions visible when content is taller than the dialog. */
  scrollableBody?: boolean
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

// Shared accessible modal. Parents mount it conditionally
// (`{open && <Modal ...>}`), so mount/unmount maps to open/close:
// focus moves in on mount and returns to the opener on unmount.
export function Modal({
  title,
  description,
  headerExtra,
  onClose,
  children,
  footer,
  maxWidthClass = 'max-w-lg',
  initialFocusRef,
  mobileScrollable = false,
  scrollableBody = false,
}: ModalProps) {
  const titleId = useId()
  const descId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const closeFromKeyboard = useEffectEvent(onClose)

  useEffect(() => {
    if (!mobileScrollable) return
    const viewport = window.visualViewport
    const frame = viewportRef.current
    if (!viewport || !frame) return

    const update = () => {
      frame.style.setProperty('--admin-modal-top', `${viewport.offsetTop}px`)
      frame.style.setProperty('--admin-modal-height', `${viewport.height}px`)
    }

    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
    }
  }, [mobileScrollable])
  // Focus stays in the dialog while the parent updates the form.
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    const panel = panelRef.current
    const initial =
      initialFocusRef?.current && panel?.contains(initialFocusRef.current)
        ? initialFocusRef.current
        : panel?.querySelector<HTMLElement>(FOCUSABLE)
    initial?.focus()

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        closeFromKeyboard()
        return
      }
      // Lightweight Tab trap: cycle within the panel.
      if (e.key === 'Tab' && panel) {
        const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
          (el) => el.offsetParent !== null
        )
        if (items.length === 0) return
        const first = items[0]
        const last = items[items.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      previouslyFocused?.focus?.()
    }
  }, [initialFocusRef])

  return (
    <div ref={viewportRef} className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${mobileScrollable ? 'admin-modal-viewport' : ''}`}>
      <div className="absolute inset-0 bg-scrim/50" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        className={`relative bg-surface rounded-2xl shadow-2xl ${maxWidthClass} w-full overflow-hidden outline-none ${mobileScrollable ? 'admin-modal' : ''} ${scrollableBody ? 'flex max-h-[calc(100dvh-2rem)] flex-col' : ''}`}
      >
        <div className="shrink-0 px-6 py-4 border-b border-slate-100">
          <h3 id={titleId} className="font-bold">
            {title}
          </h3>
          {description ? (
            <div id={descId} className="text-xs text-slate-500 mt-1">
              {description}
            </div>
          ) : null}
          {headerExtra}
        </div>
        <div className={`admin-modal-body px-6 py-4 space-y-3 ${scrollableBody ? 'min-h-0 overflow-y-auto overscroll-contain' : ''}`}>{children}</div>
        <div className="shrink-0 px-6 py-4 border-t border-slate-100 flex justify-end gap-2">{footer}</div>
      </div>
    </div>
  )
}
