import type { NextRequest } from 'next/server'
import { ObjectId } from 'mongodb'
import { requireCan } from '@/lib/authz'
import { HttpError } from '@/lib/http'
import { getCollection } from '@/lib/mongodb/connection'
import type { MongoMaterial } from '@/lib/mongodb/types'
import { errResponse, objectIdSchema } from '@/lib/validation'
import { materialDownloadName, materialFileType } from '@/lib/aics/material-files'
import { MATERIALS_MAX_BYTES } from '../../cloudinary'
import { materialDeliveryUrl, materialFormatFromRecord, materialSubjectScope } from '../../read'

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { ctx: { actor } } = await requireCan(request, { kind: 'material.list' }, 'read')
    const parsedId = objectIdSchema.safeParse((await params).id)
    if (!parsedId.success) throw new HttpError(400, 'A valid material id is required.')

    const { branch, academicYear, semester } = actor
    const materials = await getCollection<MongoMaterial>('materials')
    const material = await materials.findOne({
      _id: new ObjectId(parsedId.data), branch, kind: 'file', deletedAt: null,
      'term.academicYear': academicYear, 'term.semester': semester,
    })
    if (!material || !material.subjectCode) throw new HttpError(404, 'Material not found.')

    const subjects = await getCollection('subjects')
    const enrollment = await subjects.findOne(
      { ...materialSubjectScope(actor), code: material.subjectCode },
      { projection: { _id: 1 } },
    )
    if (!enrollment) throw new HttpError(404, 'Material not found.')

    const url = materialDeliveryUrl(material)
    if (!url) throw new HttpError(404, 'This file is unavailable.')
    const format = materialFormatFromRecord(material, url)
    const filename = materialDownloadName(material.title, format)
    const unavailable = new HttpError(502, 'This file could not be loaded. Try again.')
    const upstream = await fetch(url, {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(20_000)]),
    }).catch(() => { throw unavailable })
    if (!upstream.ok || !upstream.body || Number(upstream.headers.get('content-length')) > MATERIALS_MAX_BYTES) {
      await upstream.body?.cancel().catch(() => {})
      throw unavailable
    }

    let bytes = 0
    const file = upstream.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        bytes += chunk.byteLength
        if (bytes > MATERIALS_MAX_BYTES) controller.error(unavailable)
        else controller.enqueue(chunk)
      },
    }))
    const encodedName = encodeURIComponent(filename).replace(/['()*]/g, character => `%${character.charCodeAt(0).toString(16)}`)
    return new Response(file, {
      headers: {
        'Cache-Control': 'private, no-store',
        'Content-Type': materialFileType(format).mime,
        'Content-Disposition': `attachment; filename*=UTF-8''${encodedName}`,
        'Cross-Origin-Resource-Policy': 'same-origin',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    if (error instanceof HttpError) return errResponse(error)
    console.error('Material file read failed.')
    return errResponse(new HttpError(500, 'This file could not be loaded. Try again.'))
  }
}
