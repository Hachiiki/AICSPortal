import { NextRequest, NextResponse } from 'next/server'
import type { Collection } from 'mongodb'
import { z } from 'zod'
import { getCollection } from '@/lib/mongodb/connection'
import { requireCan } from '@/lib/authz'
import { parseQuery, errResponse, usernameSchema } from '@/lib/validation'
import { HttpError } from '@/lib/http'
import { NOTIFICATION_RETENTION_DAYS } from '@/lib/aics/notifications'
import type { MongoNotification } from '@/lib/mongodb/types'

// ============================================================
//  Sent history API — GET /api/notifications/sent
//  Query: ?sentBy=<username>&page=1&pageSize=5
// ============================================================
//
//  Faculty announcement history, three guarantees per the product
//  decision (2026-10):
//
//  1. GROUPED. One POST fans out one doc per student; every doc of
//     that send shares the exact same `createdAt` timestamp. This
//     route collapses them into one group per send, so the panel
//     reads "Sent to BS2AA · 40 students" instead of 40 rows.
//     Recipients (with resolved names/sections) ride along inside
//     each group for on-demand expansion — no duplicate records.
//
//  2. PAGINATED (server-side). `page`/`pageSize` are applied AFTER
//     grouping, newest first, so the browser only ever holds one
//     page of sends. Over-large `page` values clamp to the last
//     page so a shrinking history (expiry/deletion) can never
//     strand the client on an empty page.
//
//  3. EXPIRED AFTER 30 DAYS. The Mongo filter itself carries
//     `createdAt >= now - NOTIFICATION_RETENTION_DAYS`, so expired
//     sends are invisible here no matter the page, filter, or call
//     pattern — expiry is not just a UI illusion. Timestamps are
//     compared as Dates, never formatted strings.
//
//  Authorization mirrors the old ?sentBy= branch: the outbox
//  belongs to the session user only (staff cannot read each
//  other's), the performer must exist as faculty/admin, and the
//  branch must match the session.
// ============================================================

// Default page size for the faculty sent panel. 5 per the product
// decision; the query param stays available for other callers.
const DEFAULT_PAGE_SIZE = 5

const sentQuerySchema = z.object({
  sentBy: usernameSchema,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(DEFAULT_PAGE_SIZE),
})

interface RecipientAcc {
  username: string
  subjectCode: string
  sectionKey: string
  read: boolean
}

interface GroupAcc {
  title: string
  body: string
  taskId: string | null
  createdAt: Date
  recipients: RecipientAcc[]
  readCount: number
}

export async function GET(request: NextRequest) {
  try {
    const { sentBy, page, pageSize } = parseQuery(request, sentQuerySchema)
    const {
      ctx: { actor },
    } = await requireCan(request, { kind: 'notification.outbox' }, 'read', {
      claimedIdentity: sentBy,
    })

    // 30-day window baked into the query itself (requirement #3).
    const cutoff = new Date(Date.now() - NOTIFICATION_RETENTION_DAYS * 24 * 60 * 60 * 1000)
    const col: Collection<MongoNotification> = await getCollection('notifications')
    const filter = { branch: actor.branch, fromUsername: actor.username, createdAt: { $gte: cutoff } }

    const pageGroups = await col.aggregate<GroupAcc & { total: number; page: number }>([
      { $match: filter },
      { $group: {
        _id: { createdAt: '$createdAt', title: '$title' },
        body: { $first: '$body' },
        taskId: { $max: { $cond: [{ $eq: [{ $type: '$taskId' }, 'string'] }, '$taskId', null] } },
        readCount: { $sum: { $cond: ['$read', 1, 0] } },
        recipients: { $push: {
          username: '$studentUsername', subjectCode: '$subjectCode', sectionKey: '$sectionKey',
          read: { $eq: ['$read', true] },
        } },
      } },
      { $setWindowFields: {
        sortBy: { '_id.createdAt': -1, '_id.title': 1 },
        output: {
          rank: { $sum: 1, window: { documents: ['unbounded', 'current'] } },
          total: { $count: {}, window: { documents: ['unbounded', 'unbounded'] } },
        },
      } },
      { $set: { page: { $min: [page, { $ceil: { $divide: ['$total', pageSize] } }] } } },
      { $match: { $expr: { $eq: [{ $ceil: { $divide: ['$rank', pageSize] } }, '$page'] } } },
      { $sort: { rank: 1 } },
      { $project: {
        _id: 0, createdAt: '$_id.createdAt', title: '$_id.title', body: 1, taskId: 1, recipients: 1,
        readCount: 1, total: 1, page: 1,
      } },
    ], { allowDiskUse: true }).toArray()
    const total = pageGroups[0]?.total ?? 0
    const totalPages = Math.max(1, Math.ceil(total / pageSize))
    const safePage = pageGroups[0]?.page ?? 1

    // ---- Resolve recipient names/sections for just this page ----
    // One $in lookup instead of per-recipient queries; students whose
    // records are gone keep '' and fall back to their username.
    const usernames = Array.from(new Set(pageGroups.flatMap((g) => g.recipients.map((r) => r.username))))
    const studentsCol = await getCollection('students')
    const studentDocs = usernames.length
      ? await studentsCol
          .find({ branch: actor.branch, username: { $in: usernames } }, { projection: { username: 1, fullName: 1, section: 1 } })
          .toArray()
      : []
    const studentInfo = new Map<string, { fullName: string; section: string }>()
    for (const s of studentDocs as any[]) {
      studentInfo.set(s.username, { fullName: s.fullName || '', section: s.section || '' })
    }

    const payload = pageGroups.map((g) => {
      // Per subject-class summary with the student sections inside it.
      const sectionsMap = new Map<string, { sectionKey: string; subjectCode: string; count: number; names: Map<string, number> }>()
      const recipients = g.recipients.map((r) => {
        const info = studentInfo.get(r.username)
        let sec = sectionsMap.get(r.sectionKey)
        if (!sec) {
          sec = { sectionKey: r.sectionKey, subjectCode: r.subjectCode, count: 0, names: new Map() }
          sectionsMap.set(r.sectionKey, sec)
        }
        sec.count += 1
        if (info?.section) sec.names.set(info.section, (sec.names.get(info.section) || 0) + 1)
        return {
          username: r.username,
          fullName: info?.fullName || '',
          section: info?.section || '',
          subjectCode: r.subjectCode,
          read: r.read,
        }
      })
      recipients.sort((a, b) => (a.fullName || a.username).localeCompare(b.fullName || b.username))
      const sections = Array.from(sectionsMap.values()).map((s) => ({
        sectionKey: s.sectionKey,
        subjectCode: s.subjectCode,
        count: s.count,
        // Most-common student section first (matches roster derivation).
        sectionNames: Array.from(s.names.entries())
          .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
          .map(([name]) => name),
      }))
      sections.sort((a, b) => b.count - a.count || a.subjectCode.localeCompare(b.subjectCode))
      return {
        key: g.createdAt.toISOString(),
        title: g.title,
        body: g.body,
        createdAt: g.createdAt.toISOString(),
        total: g.recipients.length,
        readCount: g.readCount,
        taskId: g.taskId,
        sections,
        recipients,
      }
    })

    return NextResponse.json({
      ok: true,
      groups: payload,
      page: total === 0 ? 1 : safePage,
      pageSize,
      total,
      totalPages: total === 0 ? 1 : totalPages,
      cutoff: cutoff.toISOString(),
    })
  } catch (err) {
    if (err instanceof HttpError) return errResponse(err)
    console.error('Sent history read error.')
    return NextResponse.json({ ok: false, error: 'Failed to load sent history.' }, { status: 500 })
  }
}
