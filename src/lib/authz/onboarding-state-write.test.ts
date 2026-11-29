// Route-level wiring tests for the onboarding state surface (Phase 1).
//
// registry.test.ts pins the carry-forward logic; policies.test.ts pins
// the decision table. These tests pin the ROUTE wiring the recovered
// scope demands: identity derives exclusively from the authenticated
// session (the read filter and the upsert are session-stamped
// {branch, username}, never anything the client sent), unknown
// dimension keys answer 400, and persistence failures never block the
// request (persisted:false answers, including the skip-write rule
// after a failed read).
//
// No database: the two server seams are substituted with bun:test
// mock.module — @/lib/mongodb/connection (getCollection) and
// @/lib/session-auth (getAuthedSession) — exactly the
// grades-update-write.test.ts pattern. Everything between the seams
// runs real code: resolveContext, the policy table, the registry, and
// the route's own filter composition.
//
// Lives with the policy-table suites so CI discovers it via
// `bun test src/lib/authz/` (dev-only file: it ports to main only by an
// explicit convention decision, like every non-production suite).

import { beforeEach, describe, expect, it, mock } from 'bun:test'
import 'next/dist/server/node-environment-baseline'
import { ObjectId } from 'mongodb'
import { NextRequest } from 'next/server'
import type { SessionClaims } from '@/lib/session'

// ---- fixtures (seed-shaped: juan.santos, commonwealth student) ----

const claims: SessionClaims = {
  username: 'juan.santos',
  role: 'student',
  branch: 'commonwealth',
  tv: 0,
}

const baseActor = {
  _id: new ObjectId(),
  username: 'juan.santos',
  role: 'student',
  branch: 'commonwealth',
  fullName: 'Juan Dela Cruz Santos',
  academicYear: '2026-2027',
  semester: '1st Sem',
  yearLevel: '2nd Year',
  section: 'CS-2A',
  password: '',
}

const state = {
  actor: { ...baseActor },
  session: 'ok' as 'ok' | 'none',
  sessionRole: claims.role,
  doc: null as Record<string, unknown> | null,
  readFails: false,
  writeFails: false,
  findOneQueries: [] as Record<string, unknown>[],
  updateOneCalls: [] as {
    filter: Record<string, unknown>
    update: Record<string, unknown>
    options: Record<string, unknown>
  }[],
  passwordUpdates: [] as { filter: Record<string, unknown>; update: Record<string, any> }[],
}

function fakeStudents() {
  return {
    async updateOne(filter: Record<string, unknown>, update: Record<string, any>) {
      state.passwordUpdates.push({ filter, update })
      return { acknowledged: true, matchedCount: 1, modifiedCount: 1 }
    },
    async findOne(query: Record<string, unknown>) {
      return Object.entries(query).every(([k, v]) => (state.actor as Record<string, unknown>)[k] === v)
        ? { ...state.actor }
        : null
    },
  }
}

function fakeOnboardingStates() {
  return {
    async findOne(query: Record<string, unknown>) {
      state.findOneQueries.push(query)
      if (state.readFails) throw new Error('simulated onboarding read failure')
      return state.doc ? { ...state.doc } : null
    },
    async updateOne(
      filter: Record<string, unknown>,
      update: Record<string, unknown>,
      options: Record<string, unknown>
    ) {
      state.updateOneCalls.push({ filter, update, options })
      if (state.writeFails) throw new Error('simulated onboarding write failure')
      return { acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 }
    },
  }
}

// ---- the two server seams --------------------------------------------

mock.module('@/lib/session-auth', () => ({
  getAuthedSession: async () => (state.session === 'ok' ? { ...claims, role: state.sessionRole } : null),
}))

mock.module('@/lib/mongodb/connection', () => ({
  getCollection: async (name: string) => {
    if (name === 'students') return fakeStudents()
    if (name === 'onboarding_states') return fakeOnboardingStates()
    throw new Error(`onboarding-state-write test fake: unexpected collection "${name}"`)
  },
}))

// Imported AFTER the mocks are registered, so the route's module graph
// resolves the substituted seams.
const { GET, PATCH } = await import('@/app/api/onboarding/state/route')
const { POST: changePassword } = await import('@/app/api/auth/change-password/route')
const { hashPassword, verifyPassword } = await import('@/lib/password')

// ---- helpers ----------------------------------------------------------

interface StateEnvelope {
  ok: boolean
  role: string
  version: number
  dimensions: { key: string; label: string }[]
  values: Record<string, boolean>
  persisted: boolean
  error?: string
}

function req(method: 'GET' | 'PATCH', body?: Record<string, unknown>): NextRequest {
  return new Request('http://localhost/api/onboarding/state', {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }) as unknown as NextRequest
}

async function callGet(): Promise<{ status: number; body: StateEnvelope }> {
  const res = await GET(req('GET'))
  return { status: res.status, body: (await res.json()) as StateEnvelope }
}

async function callPatch(body: Record<string, unknown>): Promise<{ status: number; body: StateEnvelope }> {
  const res = await PATCH(req('PATCH', body))
  return { status: res.status, body: (await res.json()) as StateEnvelope }
}

const allFalseStudent = {
  password: false,
  profile: false,
  photo: false,
  tour: false,
  announcements: false,
}

describe('onboarding display preferences', () => {
  it('persists Tasks guide preferences without touching the overview or another account', async () => {
    const result = await callPatch({ updates: {}, preferences: { tasksGuideSeen: true, tasksGuideCompleted: true } })
    expect(result.status).toBe(200)
    expect(result.body.values).toEqual(allFalseStudent)
    expect((result.body as unknown as { preferences: unknown }).preferences).toMatchObject({ tasksGuideSeen: true, tasksGuideCompleted: true })
    expect(state.updateOneCalls[0].filter).toEqual({ branch: 'commonwealth', username: 'juan.santos' })
    expect(state.updateOneCalls[0].update.$set).toMatchObject({ 'preferences.tasksGuideSeen': true, 'preferences.tasksGuideCompleted': true })
    expect((state.updateOneCalls[0].update.$set as Record<string, unknown>).values).toBeUndefined()
  })
  it('carries shared dimensions and resets display preferences when the stored role changes', async () => {
    state.doc = { role: 'faculty', version: 1, values: { roster: true, password: true }, preferences: { welcomeSeen: true } }
    const result = await callPatch({ updates: { profile: true } })
    expect(result.body.values).toEqual({ ...allFalseStudent, password: true, profile: true })
    expect(state.updateOneCalls[0].update.$set).toMatchObject({ values: { ...allFalseStudent, password: true, profile: true }, preferences: { welcomeSeen: false, tourSkipped: false, checklistDismissed: false, tasksGuideSeen: false, tasksGuideCompleted: false } })
  })
  it('persists welcome and checklist preferences only for the session actor', async () => {
    const result = await callPatch({ updates: {}, preferences: { welcomeSeen: true, checklistDismissed: true } })
    expect(result.status).toBe(200)
    expect((result.body as unknown as { preferences: unknown }).preferences).toEqual({ welcomeSeen: true, checklistDismissed: true, tourSkipped: false, tasksGuideSeen: false, tasksGuideCompleted: false, tourNoticeReadVersion: 2, tourNoticeDismissedVersion: 2 })
    expect(state.updateOneCalls[0].filter).toEqual({ branch: 'commonwealth', username: 'juan.santos' })
    expect((state.updateOneCalls[0].update.$set as Record<string, unknown>)['preferences.welcomeSeen']).toBe(true)
    expect((state.updateOneCalls[0].update.$set as Record<string, unknown>)['preferences.checklistDismissed']).toBe(true)
    expect((state.updateOneCalls[0].update.$set as Record<string, unknown>).preferences).toBeUndefined()
  })

  it('returns saved display preferences without completing a checklist step', async () => {
    state.doc = { role: 'student', version: 1, values: allFalseStudent, preferences: { welcomeSeen: true, checklistDismissed: false } }
    const result = await callGet()
    expect((result.body as unknown as { preferences: unknown }).preferences).toEqual({ welcomeSeen: true, checklistDismissed: false, tourSkipped: false, tasksGuideSeen: false, tasksGuideCompleted: false, tourNoticeReadVersion: 1, tourNoticeDismissedVersion: 1 })
    expect(result.body.values).toEqual(allFalseStudent)
    expect(state.updateOneCalls).toHaveLength(0)
  })

  it('rejects unsupported preference fields', async () => {
    expect((await callPatch({ updates: {}, preferences: { username: 'someone.else' } })).status).toBe(400)
    expect(state.updateOneCalls).toHaveLength(0)
  })
  it('starts fresh students at the current tour release without an update prompt', async () => {
    const initial = await callGet()
    expect((initial.body as unknown as { preferences: unknown }).preferences).toMatchObject({ tourNoticeReadVersion: 2, tourNoticeDismissedVersion: 2 })
    const saved = await callPatch({ updates: {}, preferences: { welcomeSeen: true } })
    expect(saved.status).toBe(200)
    expect(state.updateOneCalls[0].update.$max).toEqual({ 'preferences.tourNoticeReadVersion': 2, 'preferences.tourNoticeDismissedVersion': 2 })
  })
  it('keeps legacy progress and uses monotonic, session-scoped notice acknowledgments', async () => {
    state.doc = { role: 'student', version: 1, values: { tour: true, profile: true }, preferences: { welcomeSeen: true, tourNoticeReadVersion: 2 } }
    const result = await callPatch({ updates: {}, preferences: { tourNoticeReadVersion: 1, tourNoticeDismissedVersion: 2 } })
    expect(result.body.values.tour).toBe(true)
    expect(result.body.values.profile).toBe(true)
    expect((result.body as unknown as { preferences: unknown }).preferences).toMatchObject({ tourNoticeReadVersion: 2, tourNoticeDismissedVersion: 2 })
    expect(state.updateOneCalls[0].filter).toEqual({ branch: 'commonwealth', username: 'juan.santos' })
    expect(state.updateOneCalls[0].update.$max).toEqual({ 'preferences.tourNoticeReadVersion': 1, 'preferences.tourNoticeDismissedVersion': 2 })
  })
  it('rejects acknowledgments for future releases and never changes another role release', async () => {
    expect((await callPatch({ updates: {}, preferences: { tourNoticeReadVersion: 999 } })).status).toBe(400)
    state.actor.role = 'faculty'
    state.sessionRole = 'faculty'
    expect((await callPatch({ updates: {}, preferences: { tourNoticeReadVersion: 2 } })).status).toBe(400)
    expect(state.updateOneCalls).toHaveLength(0)
  })
})

beforeEach(() => {
  state.actor = { ...baseActor }
  state.session = 'ok'
  state.sessionRole = claims.role
  state.doc = null
  state.readFails = false
  state.writeFails = false
  state.findOneQueries = []
  state.updateOneCalls = []
  state.passwordUpdates = []
})

describe('password onboarding after session revocation', () => {
  async function change() {
    state.actor.password = await hashPassword('old-test-password')
    return changePassword(new NextRequest('http://localhost/api/auth/change-password?username=juan.santos', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ currentPassword: 'old-test-password', newPassword: 'new-test-password' }),
    }))
  }
  it('records only the successful password step for the authorized branch and preserves revocation', async () => {
    const res = await change()
    expect(res.status).toBe(200)
    expect((await res.json()).onboardingPersisted).toBe(true)
    expect(state.passwordUpdates[0].filter).toEqual({
      _id: baseActor._id,
      username: 'juan.santos',
      branch: 'commonwealth',
      password: state.actor.password,
      tokenVersion: { $in: [0, null] },
    })
    expect(state.passwordUpdates[0].update.$set.tokenVersion).toBe(1)
    expect((await verifyPassword('new-test-password', state.passwordUpdates[0].update.$set.password)).ok).toBe(true)
    expect(state.updateOneCalls[0].filter).toEqual({ branch: 'commonwealth', username: 'juan.santos' })
    expect((state.updateOneCalls[0].update.$set as Record<string, unknown>)['values.password']).toBe(true)
    expect((state.updateOneCalls[0].update.$set as Record<string, unknown>).values).toBeUndefined()
  })
  it('keeps a successful password change successful when progress cannot be saved', async () => {
    state.writeFails = true
    const res = await change()
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ ok: true, onboardingPersisted: false })
    expect(state.passwordUpdates).toHaveLength(1)
  })
})

// ---- GET: session-stamped read wiring ---------------------------------

describe('GET /api/onboarding/state — session-stamped wiring', () => {
  it('the read filter is exactly the session-stamped {branch, username} keys', async () => {
    const { status, body } = await callGet()

    expect(status).toBe(200)
    expect(body.ok).toBe(true)
    expect(state.findOneQueries).toHaveLength(1)
    expect(state.findOneQueries[0]).toEqual({ branch: 'commonwealth', username: 'juan.santos' })
  })

  it('no stored doc answers the current registry version with every dimension false', async () => {
    const { body } = await callGet()

    expect(body.version).toBe(1)
    expect(body.values).toEqual(allFalseStudent)
    expect(body.persisted).toBe(true)
    expect(body.dimensions).toHaveLength(5)
  })

  it('a stored doc carries done steps forward', async () => {
    state.doc = {
      branch: 'commonwealth',
      username: 'juan.santos',
      role: 'student',
      version: 1,
      values: { password: true, tour: true },
      updatedAt: new Date(),
    }

    const { body } = await callGet()

    expect(body.values).toEqual({
      password: true,
      profile: false,
      photo: false,
      tour: true,
      announcements: false,
    })
  })

  it('a retired dimension drops out and newer dimensions start false (carry-forward)', async () => {
    state.doc = {
      branch: 'commonwealth',
      username: 'juan.santos',
      role: 'student',
      version: 0,
      values: { password: true, legacyStep: true },
      updatedAt: new Date(),
    }

    const { body } = await callGet()

    expect(body.version).toBe(1)
    expect(body.values).toEqual({ ...allFalseStudent, password: true })
  })

  it('a read failure is non-blocking: 200 with defaults and persisted false', async () => {
    state.readFails = true

    const { status, body } = await callGet()

    expect(status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.persisted).toBe(false)
    expect(body.values).toEqual(allFalseStudent)
  })

  it('no session is a 401', async () => {
    state.session = 'none'

    const { status } = await callGet()

    expect(status).toBe(401)
  })

  it('a corrupt actor role invalidates the session', async () => {
    state.actor = { ...baseActor, role: 'rogue' }

    const { status } = await callGet()

    expect(status).toBe(401)
  })
})

// ---- PATCH: self-stamped upsert wiring --------------------------------

describe('PATCH /api/onboarding/state — self-stamped upsert wiring', () => {
  it('the upsert filter is session-stamped and the write carries role, registry version, merged values', async () => {
    const { status, body } = await callPatch({ updates: { password: true } })

    expect(status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.values).toEqual({ ...allFalseStudent, password: true })

    expect(state.updateOneCalls).toHaveLength(1)
    const write = state.updateOneCalls[0]
    expect(write.filter).toEqual({ branch: 'commonwealth', username: 'juan.santos' })
    expect(write.options).toEqual({ upsert: true })

    const set = write.update.$set as Record<string, unknown>
    expect(set.role).toBe('student')
    expect(set.version).toBe(1)
    expect(set['values.password']).toBe(true)
    expect(set.values).toBeUndefined()
    expect(set['values.tour']).toBeUndefined()
    expect(set.updatedAt).toBeInstanceOf(Date)
  })

  it('an update merges over the stored state (done steps stay done)', async () => {
    state.doc = {
      branch: 'commonwealth',
      username: 'juan.santos',
      role: 'student',
      version: 1,
      values: { tour: true },
      updatedAt: new Date(),
    }

    const { body } = await callPatch({ updates: { password: true } })

    expect(body.values).toEqual({
      password: true,
      profile: false,
      photo: false,
      tour: true,
      announcements: false,
    })
  })

  it('an explicit false marks a done step back to not done', async () => {
    state.doc = {
      branch: 'commonwealth',
      username: 'juan.santos',
      role: 'student',
      version: 1,
      values: { password: true },
      updatedAt: new Date(),
    }

    const { body } = await callPatch({ updates: { password: false } })

    expect(body.values).toEqual(allFalseStudent)
  })

  it('unknown dimension keys are a 400 with the offending key, and nothing is written', async () => {
    const { status, body } = await callPatch({ updates: { hackThePlanet: true } })

    expect(status).toBe(400)
    expect(body.ok).toBe(false)
    expect(body.error).toContain('Unknown onboarding step')
    expect(state.updateOneCalls).toHaveLength(0)
  })

  it('non-boolean update values are a 400', async () => {
    const { status } = await callPatch({ updates: { password: 'yes' } })

    expect(status).toBe(400)
    expect(state.updateOneCalls).toHaveLength(0)
  })

  it('malformed JSON is a 400', async () => {
    const res = await PATCH(
      new Request('http://localhost/api/onboarding/state', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: '{oops',
      }) as unknown as NextRequest
    )

    expect(res.status).toBe(400)
  })

  it('a write failure is non-blocking: 200 with the computed state and persisted false', async () => {
    state.writeFails = true

    const { status, body } = await callPatch({ updates: { password: true } })

    expect(status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.persisted).toBe(false)
    expect(body.values).toEqual({ ...allFalseStudent, password: true })
  })

  it('a failed read skips the write: no updateOne at all, persisted false', async () => {
    state.readFails = true

    const { status, body } = await callPatch({ updates: { password: true } })

    expect(status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.persisted).toBe(false)
    // The skip-write rule: a map computed off the defaults must never
    // reach the database, or it would wipe steps the failed read could
    // not see.
    expect(state.updateOneCalls).toHaveLength(0)
  })

  it('no session is a 401', async () => {
    state.session = 'none'

    const { status } = await callPatch({ updates: { password: true } })

    expect(status).toBe(401)
  })

  it('a corrupt actor role invalidates the session and nothing is written', async () => {
    state.actor = { ...baseActor, role: 'rogue' }

    const { status } = await callPatch({ updates: { password: true } })

    expect(status).toBe(401)
    expect(state.updateOneCalls).toHaveLength(0)
  })
})
