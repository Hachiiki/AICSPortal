'use client'

import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { ArrowLeft, Download, FileText, LoaderCircle } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { formatMaterialBytes, materialDownloadName, materialFilePath, materialFileType } from '@/lib/aics/material-files'
import { cn } from '@/lib/utils'
import type { MaterialPdfPreviewProps } from './MaterialPdfPreview'
import type { MaterialItem } from './MaterialsTab'
import styles from './material-viewer.module.css'

function LazyPdfPreview(props: MaterialPdfPreviewProps) {
  const [Renderer, setRenderer] = useState<ComponentType<MaterialPdfPreviewProps> | null>(null)
  const { onError } = props
  useEffect(() => {
    let active = true
    void import('./MaterialPdfPreview').then(
      ({ default: component }) => { if (active) setRenderer(() => component) },
      () => { if (active) onError() },
    )
    return () => { active = false }
  }, [onError])
  return Renderer ? <Renderer {...props} /> : props.loading
}

function MaterialLoading() {
  return (
    <div role="status" className="flex min-h-40 flex-1 items-center justify-center gap-2 px-4 text-sm text-muted-foreground">
      <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" /> Loading preview…
    </div>
  )
}

function PreviewMessage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-48 flex-1 items-center justify-center p-5">
      <div className="w-full max-w-sm rounded-xl border border-line bg-surface px-5 py-7 text-center shadow-sm">
        <div className="mx-auto grid size-11 place-items-center rounded-lg bg-surface-2 text-link-strong">
          <FileText className="size-5" aria-hidden="true" />
        </div>
        <p className="mt-3 text-base font-semibold text-ink">{title}</p>
        {children}
      </div>
    </div>
  )
}

async function readTextPreview(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal })
  if (!response.ok || !response.body) throw new Error('Preview unavailable')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  const limit = 192 * 1024
  let bytes = 0
  let text = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return { text: text + decoder.decode(), shortened: false }
      const remaining = limit - bytes
      if (value.byteLength > remaining) {
        text += decoder.decode(value.subarray(0, remaining), { stream: true })
        return { text, shortened: true }
      }
      bytes += value.byteLength
      text += decoder.decode(value, { stream: true })
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}

function TextPreview({ url, onError }: { url: string; onError: () => void }) {
  const [result, setResult] = useState<{ text: string; shortened: boolean } | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    readTextPreview(url, controller.signal).then(
      (data) => { if (!controller.signal.aborted) setResult(data) },
      () => { if (!controller.signal.aborted) onError() },
    )
    return () => controller.abort()
  }, [url, onError])

  if (!result) return <MaterialLoading />
  if (!result.text) {
    return <PreviewMessage title="This file is empty"><p className="mt-1 text-sm text-muted-foreground">Download it to keep a copy.</p></PreviewMessage>
  }
  return (
    <div className="mx-auto w-full max-w-3xl px-3 py-4 sm:px-6 sm:py-6">
      <div className="rounded-lg border border-line bg-surface shadow-sm">
        <pre className="whitespace-pre-wrap wrap-anywhere px-4 py-5 font-mono text-[0.875rem] leading-7 text-ink sm:px-7 sm:py-6">{result.text}</pre>
        {result.shortened && (
          <p className="border-t border-line px-4 py-3 text-sm text-muted-foreground sm:px-7">This preview shows the start of the file. Download it to read the rest.</p>
        )}
      </div>
    </div>
  )
}

function ImagePreview({ url, title, onError }: { url: string; title: string; onError: () => void }) {
  const [loaded, setLoaded] = useState(false)
  return (
    <div className="grid min-h-full place-items-center p-3 sm:p-6">
      {!loaded && <MaterialLoading />}
      <img src={url} alt={title} onLoad={() => setLoaded(true)} onError={onError} className={loaded ? 'block h-auto max-w-full rounded-sm' : 'hidden'} />
    </div>
  )
}

export function MaterialViewer({ material, subjectTitle, close, restoreFocus }: {
  material: MaterialItem
  subjectTitle?: string
  close: () => void
  restoreFocus: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const reader = useRef<HTMLDivElement>(null)
  const downloadRequest = useRef<AbortController | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState(false)
  const [previewError, setPreviewError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const url = materialFilePath(material._id)
  const { preview } = materialFileType(material.format)
  const subject = [material.subjectCode, subjectTitle].filter(Boolean).join(' · ')
  const fileDetails = [material.format?.toUpperCase(), formatMaterialBytes(material.bytes)].filter(Boolean).join(' · ')

  useEffect(() => () => downloadRequest.current?.abort(), [])

  async function download() {
    if (downloadRequest.current) return
    const controller = new AbortController()
    downloadRequest.current = controller
    setDownloading(true)
    setDownloadError(false)
    try {
      const response = await fetch(url, { signal: controller.signal })
      if (!response.ok) throw new Error('Download unavailable')
      const blob = await response.blob()
      if (controller.signal.aborted) return
      const blobUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = blobUrl
      link.download = materialDownloadName(material.title, material.format)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 30_000)
    } catch {
      if (!controller.signal.aborted) setDownloadError(true)
    } finally {
      downloadRequest.current = null
      if (!controller.signal.aborted) setDownloading(false)
    }
  }

  const showPreviewError = useCallback(() => setPreviewError(true), [])

  function retry() {
    reader.current?.focus({ preventScroll: true })
    setPreviewError(false)
    setAttempt((value) => value + 1)
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) close() }}>
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={(event) => { event.preventDefault(); heading.current?.focus({ preventScroll: true }) }}
        onCloseAutoFocus={(event) => { event.preventDefault(); restoreFocus() }}
        className={cn(styles.dialog, 'inset-0 z-[65] flex h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-0 bg-surface p-0 text-ink motion-reduce:animate-none sm:max-w-none')}
      >
        <header className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 border-b border-line bg-surface pt-[max(0.625rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-5 sm:pb-2.5">
          <Button type="button" variant="ghost" className="col-start-1 row-start-1 -ml-2 h-11 px-2.5 text-muted-foreground" onClick={close} aria-label="Back to materials">
            <ArrowLeft aria-hidden="true" /> Materials
          </Button>
          <div className="col-span-2 row-start-2 min-w-0 pt-2 pb-3 sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:border-l sm:border-line sm:py-0 sm:pl-5">
            <DialogTitle ref={heading} tabIndex={-1} title={material.title} className="line-clamp-3 wrap-anywhere text-lg leading-snug font-semibold tracking-tight outline-none sm:line-clamp-2">
              {material.title}
            </DialogTitle>
            <DialogDescription className="mt-1 flex items-baseline gap-2 text-xs leading-relaxed text-muted-foreground">
              <span className="min-w-0 truncate" title={subject}>{subject}</span>
              {fileDetails && <><span aria-hidden="true" className="text-muted-foreground/70">/</span><span className="shrink-0 whitespace-nowrap">{fileDetails}</span></>}
            </DialogDescription>
            {downloadError && <p role="alert" className="mt-2 text-sm text-destructive">The file could not be downloaded. Try again.</p>}
          </div>
          <Button type="button" variant="outline" className="col-start-2 row-start-1 h-11 justify-self-end sm:col-start-3" aria-disabled={downloading} onClick={download}>
            {downloading ? <LoaderCircle className="motion-safe:animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
            {downloading ? 'Downloading…' : 'Download'}
          </Button>
        </header>

        <div ref={reader} role="region" aria-label="File preview" tabIndex={0} className="flex min-h-0 flex-1 flex-col overflow-auto overscroll-contain bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-link-strong">
          {previewError ? (
            <PreviewMessage title="Preview unavailable">
              <p role="alert" className="mt-1 text-sm text-muted-foreground">The preview could not be loaded. Try again or download the file.</p>
              <Button type="button" variant="outline" className="mt-4 h-11" onClick={retry}>Try again</Button>
            </PreviewMessage>
          ) : preview === 'pdf' ? (
            <LazyPdfPreview key={attempt} url={url} reader={reader} onError={showPreviewError} loading={<MaterialLoading />} />
          ) : preview === 'text' ? (
            <TextPreview key={attempt} url={url} onError={showPreviewError} />
          ) : preview === 'image' ? (
            <ImagePreview key={attempt} url={url} title={material.title} onError={showPreviewError} />
          ) : (
            <PreviewMessage title="Download to open this file">
              <p className="mt-1 text-sm text-muted-foreground">Use an app on your device that supports this file type.</p>
            </PreviewMessage>
          )}
        </div>
        <div aria-hidden="true" className="shrink-0 bg-surface-2 pb-[env(safe-area-inset-bottom)]" />
      </DialogContent>
    </Dialog>
  )
}
