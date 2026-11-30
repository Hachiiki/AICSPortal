import { ObjectId } from 'mongodb'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireCan } from '@/lib/authz'
import { HttpError } from '@/lib/http'
import { getCollection } from '@/lib/mongodb/connection'
import type { MongoModerationLog } from '@/lib/mongodb/types'
import { errResponse, parseQuery } from '@/lib/validation'

const querySchema = z.object({ before: z.string().regex(/^[a-f0-9]{24}$/i).optional() })
const pageSize = 25

export async function GET(request: NextRequest) {
  try {
    const { ctx } = await requireCan(request, { kind: 'admin.moderation' }, 'read')
    const { before } = parseQuery(request, querySchema)
    const logs = await getCollection<Omit<MongoModerationLog, '_id'>>('moderation_logs')
    const rows = await logs.find(
      { branch: ctx.actor.branch, ...(before ? { _id: { $lt: new ObjectId(before) } } : {}) },
      { projection: { surface: 1, ruleId: 1, action: 1, actorUsername: 1, actorRole: 1, reviewPending: 1, createdAt: 1 } }
    ).sort({ _id: -1 }).limit(pageSize + 1).toArray()
    const entries = rows.slice(0, pageSize).map(row => ({
      id: row._id.toHexString(),
      surface: row.surface,
      rule: row.ruleId,
      action: row.action,
      account: row.actorUsername,
      role: row.actorRole,
      reviewPending: row.reviewPending,
      createdAt: row.createdAt,
    }))
    return NextResponse.json({
      ok: true,
      entries,
      next: rows.length > pageSize ? entries.at(-1)?.id : null,
    })
  } catch (error) {
    if (error instanceof HttpError) return errResponse(error)
    console.error('Moderation log read failed.')
    return NextResponse.json({ ok: false, error: 'Unable to load moderation decisions.' }, { status: 500 })
  }
}
