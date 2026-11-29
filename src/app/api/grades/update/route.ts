import { invalidateAdminStats } from '@/lib/admin-stats-cache'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getCollection } from '@/lib/mongodb/connection'
import { loadGradeUpdateRows, gradeUpdateRowKey } from '@/lib/mongodb/grade-update-rows'
import { gradeRowStateFromDoc } from '@/lib/authz/relations'
import { spoofCheck } from '@/lib/session'
import { resolveContext, createRelations, createScopes, can, editablePeriodGuard, type Period } from '@/lib/authz'
import { parseBody, errResponse } from '@/lib/validation'
import { HttpError } from '@/lib/http'
import { computedFinalINCasZero, remarksFor, validGrade } from '@/lib/aics/grades'

// ---- Zod input schemas (the only place grade-sheet input is shaped) ----
// Row-level outcomes (reasons per update) stay manual below — the schema
// shapes and types the envelope, the per-row guards keep their honest
// per-row results.
const gradeUpdateItemSchema = z.object({
  studentUsername: z.string().optional(),
  subjectCode: z.string().optional(),
  branch: z.string().optional(),
  prelim: z.string().optional(),
  midterm: z.string().optional(),
  finals: z.string().optional(),
  finalGrade: z.string().optional(),
  remarks: z.string().optional(),
  academicYear: z.string().optional(),
  semester: z.string().optional(),
  // FIX-H1a (C3.3): withdraw a submitted period back to draft (audited).
  // A withdrawal item carries no grade values; mixed items are rejected
  // per row (issue #58).
  withdraw: z.enum(['prelim', 'midterm', 'finals'], { error: 'Invalid request shape.' }).optional(),
})

const gradeUpdateSchema = z.object({
  updates: z.array(gradeUpdateItemSchema).min(1, { message: 'No updates provided.' }),
  // Legacy spoof-check field; identity always comes from the session.
  performedBy: z.string().optional(),
})


export async function PATCH(request: NextRequest) {
  let statsChanged = false
  try {
    const { updates, performedBy } = await parseBody(request, gradeUpdateSchema)
    // C2.5: canonical actor first; the spoof check is preserved.
    const ctx = await resolveContext(request)
    if (!ctx) throw new HttpError(401, 'Unauthorized')
    const spoof = spoofCheck(ctx.claims, performedBy)
    if (spoof) {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 })
    }
    const rel = createRelations(ctx)
    // Issue #86: write-side scope fragments (the same source the
    // grades/submit write filter composes). gradeRow() keys ownership on
    // the DB actor doc — the authoritative record resolveContext read —
    // never the JWT claim, matching every other fragment in scopes.ts.
    const scope = createScopes(ctx)
    const performedByUser = ctx.actor.username

    // C2.5: the faculty-role, claims-vs-DB branch parity, per-row
    // claimed-branch parity, row existence, professor-of-record, and
    // (C3.3) grade-status state decisions run per row in the grade.period
    // policy case (policies.ts). Per-row deny errors map to the envelope
    // reasons, so the 207 partial-success shape is preserved; the row
    // fetch below stays for the audit trail and the finalGrade compute.
    const col = await getCollection('subjects')
    const auditCol = await getCollection('grade_audits')
    const batch = ctx.actor.role === 'faculty' ? await loadGradeUpdateRows(col, ctx.actor.branch, updates) : null
    const results: {
      ok: boolean
      studentUsername: string
      subjectCode: string
      academicYear?: string
      semester?: string
      finalGrade?: string
      remarks?: string
      reason?: string
    }[] = []
    let auditOk = true

    for (const update of updates) {
      const { studentUsername, subjectCode, branch, prelim, midterm, finals, finalGrade, remarks, academicYear, semester, withdraw } = update

      // BUG-010: keys reaching Mongo filters must be strings; objects become operators.
      if (typeof studentUsername !== 'string' || !studentUsername || typeof subjectCode !== 'string' || !subjectCode || typeof branch !== 'string' || !branch) {
        results.push({ ok: false, studentUsername: String(studentUsername ?? ''), subjectCode: String(subjectCode ?? ''), reason: 'Invalid keys' })
        continue
      }
      if ((academicYear !== undefined && typeof academicYear !== 'string') || (semester !== undefined && typeof semester !== 'string')) {
        results.push({ ok: false, studentUsername, subjectCode, reason: 'Invalid term' })
        continue
      }

      const term = { academicYear: academicYear ?? '', semester: semester ?? '' }
      const batchRow = batch?.get(gradeUpdateRowKey({ studentUsername, subjectCode, academicYear, semester }))
      const rowRelations = batchRow === undefined ? rel : {
        ...rel,
        gradeRowState: async () => batchRow ? gradeRowStateFromDoc(batchRow) : null,
      }
      const rowIdentity = batchRow ? { _id: batchRow._id } : {}

      // FIX-H1a (C3.3): withdrawal items — submitted -> draft for the
      // named period, audited as action 'withdraw'. Mixed items (values
      // alongside withdraw) are rejected per row (issue #58).
      if (withdraw !== undefined) {
        if (prelim !== undefined || midterm !== undefined || finals !== undefined || finalGrade !== undefined || remarks !== undefined) {
          results.push({ ok: false, studentUsername, subjectCode, reason: 'Invalid request' })
          continue
        }
        const decision = await can(ctx, rowRelations, {
          kind: 'grade.period',
          studentUsername,
          subjectCode,
          term,
          period: withdraw,
          branch,
        }, 'withdraw')
        if (!decision.ok) {
          results.push({ ok: false, studentUsername, subjectCode, reason: decision.error })
          continue
        }
        const existing = batchRow === undefined ? await col.findOne({ studentUsername, branch, code: subjectCode, ...(academicYear ? { academicYear } : {}), ...(semester ? { semester } : {}) }) : batchRow
        if (!existing) {
          results.push({ ok: false, studentUsername, subjectCode, reason: 'Not found' })
          continue
        }
        const periodKey = `${withdraw}Status`
        // The submitted guard rides the write filter itself (atomic), so a
        // raced resubmit cannot be clobbered by the withdrawal.
        // Issue #86: the ownership key rides it too — a stamp flipped
        // between the gate read and the write no-ops here (modifiedCount 0,
        // reason 'Not submitted') instead of withdrawing a row the actor
        // no longer owns.
        const result = await col.updateOne(
          { ...scope.gradeRow(studentUsername, subjectCode, term), ...rowIdentity, [periodKey]: 'submitted' },
          { $set: { [periodKey]: 'draft', gradeStatus: 'draft' } }
        )
        if (result.modifiedCount > 0) {
          statsChanged = true
          try {
            await auditCol.insertMany([{
              branch,
              studentUsername,
              subjectCode,
              academicYear: existing.academicYear || academicYear || '',
              semester: existing.semester || semester || '',
              period: withdraw,
              oldValue: 'submitted',
              newValue: 'draft',
              action: 'withdraw',
              performedBy: performedByUser,
              performedAt: new Date(),
            }])
          } catch (auditErr) {
            console.error('Grade withdraw audit insert failed.')
            auditOk = false
          }
          results.push({ ok: true, studentUsername, subjectCode })
        } else {
          results.push({ ok: false, studentUsername, subjectCode, reason: 'Not submitted' })
        }
        continue
      }

      // C2.5/C3.3: per-row decision (grade.period update). The state
      // machine runs per touched period — a row touching several periods
      // must find every one of them '' or 'draft'; the structural default
      // stays 'finals' for finalGrade/remarks-only rows. gradeRowState is
      // memoized per Relations instance, so the extra decisions cost no
      // extra queries.
      const touched: Period[] = [
        ...(prelim !== undefined ? (['prelim'] as Period[]) : []),
        ...(midterm !== undefined ? (['midterm'] as Period[]) : []),
        ...(finals !== undefined ? (['finals'] as Period[]) : []),
      ]
      const periodsToCheck: Period[] = touched.length > 0 ? touched : ['finals']
      let rowReason: string | null = null
      for (const p of periodsToCheck) {
        const decision = await can(ctx, rowRelations, {
          kind: 'grade.period',
          studentUsername,
          subjectCode,
          term,
          period: p,
          branch,
        }, 'update')
        if (!decision.ok) {
          rowReason = decision.error
          break
        }
      }
      if (rowReason) {
        results.push({ ok: false, studentUsername, subjectCode, reason: rowReason })
        continue
      }

      // Fetch existing for audit and for finalGrade compute
      const existing = batchRow === undefined ? await col.findOne({ studentUsername, branch, code: subjectCode, ...(academicYear ? { academicYear } : {}), ...(semester ? { semester } : {}) }) : batchRow
      if (!existing) {
        results.push({ ok: false, studentUsername, subjectCode, reason: 'Not found' })
        continue
      }

      // BUG-008: validate grade values before they reach $set.
      let invalidReason: string | null = null
      for (const [label, val] of [['prelim', prelim], ['midterm', midterm], ['finals', finals]] as const) {
        if (val !== undefined && !validGrade(val)) {
          invalidReason = `Invalid ${label}`
          break
        }
      }
      if (invalidReason) {
        results.push({ ok: false, studentUsername, subjectCode, reason: invalidReason })
        continue
      }
      if (finalGrade !== undefined && !validGrade(finalGrade)) {
        results.push({ ok: false, studentUsername, subjectCode, reason: 'Invalid finalGrade' })
        continue
      }

      const setDoc: Record<string, string> = {}
      const auditEntries: any[] = []
      const now = new Date()

      const pushAudit = (period: string, oldVal: string, newVal: string) => {
        if (oldVal !== newVal) {
          auditEntries.push({
            branch,
            studentUsername,
            subjectCode,
            academicYear: existing.academicYear || academicYear || '',
            semester: existing.semester || semester || '',
            period,
            oldValue: oldVal || '',
            newValue: newVal || '',
            action: 'save',
            performedBy: performedByUser,
            performedAt: now,
          })
        }
      }

      if (prelim !== undefined) {
        const old = existing.prelim || ''
        const nv = String(prelim)
        setDoc.prelim = nv
        setDoc.prelimStatus = 'draft'
        setDoc.gradeStatus = 'draft'
        pushAudit('prelim', old, nv)
      }
      if (midterm !== undefined) {
        const old = existing.midterm || ''
        const nv = String(midterm)
        setDoc.midterm = nv
        setDoc.midtermStatus = 'draft'
        setDoc.gradeStatus = 'draft'
        pushAudit('midterm', old, nv)
      }
      if (finals !== undefined) {
        const old = existing.finals || ''
        const nv = String(finals)
        setDoc.finals = nv
        setDoc.finalsStatus = 'draft'
        setDoc.gradeStatus = 'draft'
        pushAudit('finals', old, nv)
      }

      // Period saves use the current stored values. Older clients may still
      // send a final derived from their local copy of the grade sheet.
      if (touched.length) {
        const p = prelim !== undefined ? String(prelim) : existing.prelim || ''
        const m = midterm !== undefined ? String(midterm) : existing.midterm || ''
        const f = finals !== undefined ? String(finals) : existing.finals || ''
        const computed = computedFinalINCasZero(p, m, f)
        if (computed) {
          setDoc.finalGrade = computed
          setDoc.finalGradeScale = 'percentage'
          setDoc.remarks = remarksFor(computed)
          pushAudit('finalGrade', existing.finalGrade || '', computed)
        }
      } else if (finalGrade !== undefined) {
        setDoc.finalGrade = String(finalGrade)
        pushAudit('finalGrade', existing.finalGrade || '', String(finalGrade))
      }

      if (!touched.length && remarks !== undefined) {
        const old = existing.remarks || ''
        const nv = String(remarks)
        setDoc.remarks = nv
        pushAudit('finalGrade', old, nv)
      }

      if (Object.keys(setDoc).length === 0) {
        results.push({ ok: false, studentUsername, subjectCode, reason: 'No changes' })
        continue
      }

      // Issue #86 (TOCTOU defense-in-depth): the ownership key and the
      // gate's per-period state rule ride the write filter itself —
      // atomically with the write. A stamp flipped between the gate read
      // and this write no-ops (reason 'No change'); a period locked
      // (submitted/released) in that window no-ops too, exactly as the
      // gate would have denied it. The guards cover exactly the periods
      // the gate checked (touched periods, or the structural 'finals'
      // default for finalGrade/remarks-only rows), so gate and write
      // agree by construction; $nin mirrors the gate's allow rule
      // (deny only 'submitted'/'released', everything else editable).
      const stateGuards: Record<string, { $nin: string[] }> = {}
      for (const p of periodsToCheck) {
        Object.assign(stateGuards, editablePeriodGuard(p))
      }
      const gradeSnapshot = {
        prelim: existing.prelim ?? null,
        midterm: existing.midterm ?? null,
        finals: existing.finals ?? null,
        finalGrade: existing.finalGrade ?? null,
        remarks: existing.remarks ?? null,
      }
      const result = await col.updateOne(
        { ...scope.gradeRow(studentUsername, subjectCode, term), ...rowIdentity, ...stateGuards, ...gradeSnapshot },
        { $set: setDoc }
      )

      if (result.modifiedCount > 0) statsChanged = true

      // Issue #86: audits record changes that LANDED. When the ownership
      // key or a state guard no-ops the write (modifiedCount 0), the
      // values computed above never reached the row — persisting the
      // audit entries would claim a change that did not happen. Mirrors
      // the withdraw path's existing modifiedCount gate; the
      // attempted-vs-landed distinction stays honest.
      if (result.modifiedCount > 0 && auditEntries.length > 0) {
        // BUG-011: never swallow audit failures silently; flag them for observability.
        try {
          await auditCol.insertMany(auditEntries)
        } catch (auditErr) {
          console.error('Grade audit insert failed.')
          auditOk = false
        }
      }

      results.push({
        ok: result.modifiedCount > 0,
        studentUsername,
        subjectCode,
        academicYear: term.academicYear,
        semester: term.semester,
        ...(result.modifiedCount > 0 ? {
          finalGrade: setDoc.finalGrade ?? existing.finalGrade,
          remarks: setDoc.remarks ?? existing.remarks,
        } : {}),
        ...(result.modifiedCount === 0 ? {
          reason: batchRow && result.matchedCount === 0 ? 'Grade changed while saving. Reload and retry.' : 'No change',
        } : {}),
      })
    }

    const successCount = results.filter((r) => r.ok).length
    const failCount = results.filter((r) => !r.ok).length

    // BUG-014: honest envelope — ok reflects whether anything succeeded.
    const status = failCount === 0 ? 200 : successCount === 0 ? 400 : 207
    return NextResponse.json(
      {
        ok: successCount > 0,
        message: `${successCount} updated, ${failCount} skipped`,
        results,
        ...(auditOk ? {} : { auditWarning: 'Some grade audits failed to persist. See server logs.' }),
      },
      { status }
    )
  } catch (err) {
    if (err instanceof HttpError) return errResponse(err)
    console.error('Grade update error.')
    return NextResponse.json({ ok: false, error: 'Failed to update grades.' }, { status: 500 })
  } finally {
    if (statsChanged) invalidateAdminStats()
  }
}
