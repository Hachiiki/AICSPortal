'use client'

import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react'
import { AnnotationMode, GlobalWorkerOptions, TextLayer, getDocument, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist'
import { Button } from '@/components/ui/button'
import styles from './material-pdf-preview.module.css'

const zoomLevels = [1, 1.5, 2, 2.5]
const maxCanvasPixels = 4_000_000

function PdfPage({ document, pageNumber, width, zoom, onError }: {
  document: PDFDocumentProxy
  pageNumber: number
  width: number
  zoom: number
  onError: () => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ width: number; height: number; scale: number } | null>(null)

  useEffect(() => {
    const target = canvas.current
    const layer = text.current
    if (!target || !layer) return
    let disposed = false
    let renderTask: RenderTask | undefined
    let textLayer: TextLayer | undefined

    async function render() {
      if (!target || !layer) return
      const page = await document.getPage(pageNumber)
      if (disposed) return
      const original = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: width * zoom / original.width })
      const outputScale = Math.min(window.devicePixelRatio || 1, 2, 4096 / Math.max(viewport.width, viewport.height), Math.sqrt(maxCanvasPixels / (viewport.width * viewport.height)))
      target.width = Math.max(1, Math.floor(viewport.width * outputScale))
      target.height = Math.max(1, Math.floor(viewport.height * outputScale))
      setSize({ width: viewport.width, height: viewport.height, scale: viewport.scale * viewport.userUnit })
      renderTask = page.render({
        canvas: target, viewport,
        transform: [outputScale, 0, 0, outputScale, 0, 0],
        annotationMode: AnnotationMode.DISABLE,
      })
      textLayer = new TextLayer({ textContentSource: page.streamTextContent(), container: layer, viewport })
      void textLayer.render().catch(() => {})
      await renderTask.promise
    }

    void render().catch(() => { if (!disposed) onError() })
    return () => {
      disposed = true
      renderTask?.cancel()
      textLayer?.cancel()
      layer.replaceChildren()
      target.width = 0
      target.height = 0
    }
  }, [document, pageNumber, width, zoom, onError])

  return (
    <div
      role="group"
      aria-label={`Page ${pageNumber} of ${document.numPages}`}
      className="relative mx-auto bg-white shadow-sm ring-1 ring-black/10"
      style={size ? { width: size.width, height: size.height, '--total-scale-factor': size.scale } as CSSProperties : undefined}
    >
      <canvas ref={canvas} aria-hidden="true" className="block h-full w-full" />
      <div ref={text} className={styles.textLayer} />
    </div>
  )
}

export interface MaterialPdfPreviewProps {
  url: string
  reader: RefObject<HTMLDivElement | null>
  onError: () => void
  loading: ReactNode
}

export default function MaterialPdfPreview({ url, reader, onError, loading }: MaterialPdfPreviewProps) {
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null)
  const [page, setPage] = useState(1)
  const [zoomIndex, setZoomIndex] = useState(0)
  const [availableWidth, setAvailableWidth] = useState(0)

  useEffect(() => {
    const element = reader.current
    if (!element) return
    const observer = new ResizeObserver(() => setAvailableWidth(element.clientWidth))
    observer.observe(element)
    return () => observer.disconnect()
  }, [reader])

  useEffect(() => {
    let task: ReturnType<typeof getDocument> | undefined
    const controller = new AbortController()
    async function load() {
      const response = await fetch(url, { signal: controller.signal })
      if (!response.ok) throw new Error('Preview unavailable')
      const data = await response.arrayBuffer()
      if (controller.signal.aborted) return
      GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href
      task = getDocument({
        data,
        enableXfa: false,
        useWasm: false,
        maxImageSize: 32_000_000,
        canvasMaxAreaInBytes: 16_000_000,
      })
      const pdf = await task.promise
      if (!controller.signal.aborted) setDocument(pdf)
    }
    void load().catch(() => { if (!controller.signal.aborted) onError() })
    return () => {
      controller.abort()
      void task?.destroy().catch(() => {})
    }
  }, [url, onError])

  if (!document || availableWidth < 48) return loading

  const pageWidth = Math.min(availableWidth - 24, 880)
  const zoom = zoomLevels[zoomIndex]
  const controlClass = 'size-11 p-0 aria-disabled:text-muted-foreground/45 aria-disabled:hover:bg-transparent'
  function changePage(nextPage: number) {
    setPage(nextPage)
    reader.current?.scrollTo({ top: 0, left: 0 })
  }

  return (
    <>
      <div className="sticky top-0 left-0 z-10 flex w-full shrink-0 flex-wrap items-center justify-between gap-x-1 border-b border-line bg-surface px-2 sm:px-5">
        <div className="flex items-center">
          <Button type="button" variant="ghost" className={controlClass} aria-label="Previous page" aria-disabled={page === 1} onClick={() => { if (page > 1) changePage(page - 1) }}><ChevronLeft aria-hidden="true" /></Button>
          <span aria-live="polite" aria-atomic="true" className="min-w-11 text-center text-xs whitespace-nowrap text-muted-foreground tabular-nums">
            Page {page} of {document.numPages}
          </span>
          <Button type="button" variant="ghost" className={controlClass} aria-label="Next page" aria-disabled={page === document.numPages} onClick={() => { if (page < document.numPages) changePage(page + 1) }}><ChevronRight aria-hidden="true" /></Button>
        </div>
        <div className="flex items-center">
          <Button type="button" variant="ghost" className={controlClass} aria-label="Zoom out" aria-disabled={zoomIndex === 0} onClick={() => setZoomIndex(Math.max(0, zoomIndex - 1))}><Minus aria-hidden="true" /></Button>
          <span aria-live="polite" className="min-w-10 text-center text-xs whitespace-nowrap text-muted-foreground tabular-nums">
            {zoomIndex === 0 ? <>Fit<span className="sr-only"> width</span></> : `${zoom * 100}%`}
          </span>
          <Button type="button" variant="ghost" className={controlClass} aria-label="Zoom in" aria-disabled={zoomIndex === zoomLevels.length - 1} onClick={() => setZoomIndex(Math.min(zoomLevels.length - 1, zoomIndex + 1))}><Plus aria-hidden="true" /></Button>
        </div>
      </div>
      <div className="w-max min-w-full shrink-0 px-3 py-4 sm:py-5 [@media(max-height:34rem)]:py-3" style={{ minWidth: Math.max(availableWidth, pageWidth * zoom + 24) }}>
        <PdfPage key={`${page}-${pageWidth}-${zoom}`} document={document} pageNumber={page} width={pageWidth} zoom={zoom} onError={onError} />
      </div>
    </>
  )
}
