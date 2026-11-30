const formats = {
  pdf: { preview: 'pdf', mime: 'application/pdf' },
  txt: { preview: 'text', mime: 'text/plain; charset=utf-8' },
  csv: { preview: 'text', mime: 'text/plain; charset=utf-8' },
  jpg: { preview: 'image', mime: 'image/jpeg' },
  jpeg: { preview: 'image', mime: 'image/jpeg' },
  png: { preview: 'image', mime: 'image/png' },
  webp: { preview: 'image', mime: 'image/webp' },
  gif: { preview: 'image', mime: 'image/gif' },
  doc: { preview: null, mime: 'application/octet-stream' },
  docx: { preview: null, mime: 'application/octet-stream' },
  ppt: { preview: null, mime: 'application/octet-stream' },
  pptx: { preview: null, mime: 'application/octet-stream' },
  xls: { preview: null, mime: 'application/octet-stream' },
  xlsx: { preview: null, mime: 'application/octet-stream' },
  zip: { preview: null, mime: 'application/octet-stream' },
} as const

export function materialFormat(value?: string | null): keyof typeof formats | undefined {
  const name = value?.toLowerCase()
  return name && Object.hasOwn(formats, name) ? name as keyof typeof formats : undefined
}

export function materialFileType(value?: string | null) {
  const format = materialFormat(value)
  return format ? formats[format] : { preview: null, mime: 'application/octet-stream' }
}

export function materialFilePath(id: string) {
  return `/api/materials/${encodeURIComponent(id)}/file`
}

export function materialDownloadName(title: string, value?: string | null) {
  const format = materialFormat(value)
  const name = title.toWellFormed().replace(/[\\/:*?"<>|\p{Cc}\p{Cf}]/gu, '_').trim().replace(/^[. ]+|[. ]+$/g, '') || 'material'
  return format && !name.toLowerCase().endsWith(`.${format}`) ? `${name}.${format}` : name
}

export function formatMaterialBytes(bytes: number | null): string | null {
  if (bytes === null || bytes === undefined) return null
  if (bytes < 1024) return `${bytes}\u00a0B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}\u00a0KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)}\u00a0MB`
}
