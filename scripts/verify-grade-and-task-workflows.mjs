import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { MongoClient } from 'mongodb'
import { chromium } from 'playwright'
import { hashPassword } from '../src/lib/password.ts'
import { measureAdvance } from './onboarding/settle-timing.mjs'
import { summarizeOrdinaryTimingRun } from './onboarding/ordinary-timing.mjs'

const mongoUri = process.env.WORKFLOW_TEST_MONGODB || 'mongodb://127.0.0.1:27017'
const mongoTarget = new URL(mongoUri)
assert.equal(mongoTarget.protocol, 'mongodb:')
assert.equal(mongoTarget.hostname, '127.0.0.1', 'Use a disposable loopback MongoDB server.')
assert.ok(!mongoTarget.username && !mongoTarget.password && !mongoTarget.search && !mongoTarget.hash)
const database = 'aics_workflow_test_' + randomBytes(8).toString('hex')
const port = Number(process.env.WORKFLOW_TEST_PORT || 4372)
const origin = `http://127.0.0.1:${port}`
const branch = 'commonwealth'
const term = { academicYear: '2026-2027', semester: '1st Sem', yearLevel: '2nd Year' }
const oldTerm = { ...term, academicYear: '2025-2026', semester: '2nd Sem' }
const roleSpecs = {
  student: {
    username: 'fixture.new-student', completion: 'tour',
    steps: ['Your student dashboard', 'Keep up with announcements', 'Your academic record', 'Find coursework in Tasks', 'Plan around campus events', 'Your profile and account', 'You have reached the last step'],
  },
  faculty: {
    username: 'fixture.new-faculty', completion: 'facultyTour',
    steps: ['Your teaching dashboard', 'Find your classes', 'Encode and submit grades', 'Notify a section', 'Find help and replay this tour'],
  },
  admin: {
    username: 'fixture.new-admin', completion: 'adminTour',
    steps: ['See the school overview', 'Find students and faculty', 'Review submitted grades', 'Manage campus announcements', 'Find help and replay this tour'],
  },
}
const useProduction = process.env.WORKFLOW_TEST_PRODUCTION === '1'
const professorUsername = 'fixture.faculty'
const studentUsername = 'fixture.alice'
const password = randomUUID()
const mongo = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 5000 })
const db = mongo.db(database)
const subjects = db.collection('subjects')
const audits = db.collection('grade_audits')
let server
let browser

function subject(studentUsername, code, extra) {
  return {
    ...term, branch, studentUsername, code, title: code, professorUsername, professor: 'Test Faculty',
    professorEmail: 'faculty@example.invalid', schedule: 'Mon 9:00 AM', room: 'Lab 1', units: 3,
    prelim: '90', midterm: '88', finals: '87', finalGrade: '88.20', remarks: 'Very Good',
    prelimStatus: 'draft', midtermStatus: '', finalsStatus: '', gradeStatus: 'draft', ...extra,
  }
}

async function seed() {
  const accounts = [
    [professorUsername, 'Test Faculty', 'faculty'],
    ['fixture.registrar', 'Test Registrar', 'admin'],
    [studentUsername, 'Alice Example', 'student'],
    ['fixture.bob', 'Bob Example', 'student'],
    ['fixture.carol', 'Carol Example', 'student'],
    ['fixture.dana', 'Dana Example', 'student'],
    ...Object.entries(roleSpecs).map(([role, { username }]) => [username, 'New Example', role]),
  ]
  const hashed = await hashPassword(password)
  await db.collection('students').insertMany(accounts.map(([username, fullName, role], i) => ({
    username, fullName, firstName: fullName.split(' ')[0], lastName: fullName.split(' ')[1],
    middleName: '', branch, branchAddress: 'QA Campus', role, password: hashed, tokenVersion: 0,
    studentNumber: `QA-${i}`, enrollmentStatus: 'Enrolled', section: 'QA1', program: 'BSCS', programShort: 'BSCS',
    documents: [], gpa: '', ...term,
  })))
  await db.collection('onboarding_states').insertMany([
    [studentUsername, 'student', { profile: true }],
    [professorUsername, 'faculty', { roster: true }],
    ['fixture.registrar', 'admin', { directory: true }],
  ].map(([username, role, values]) => ({
    branch, username, role, version: 1, values,
    preferences: { welcomeSeen: true, checklistDismissed: true, tourNoticeReadVersion: 1, tourNoticeDismissedVersion: 1 },
    updatedAt: new Date(),
  })))
  await subjects.insertMany([
    subject(studentUsername, 'QA101'),
    subject('fixture.bob', 'QA101'),
    subject('fixture.carol', 'QA102', { prelimStatus: 'released', midtermStatus: 'draft', finals: '', finalGrade: '' }),
    subject('fixture.dana', 'QA103'),
    subject('fixture.dana', 'QA103', oldTerm),
  ])
  await db.collection('moderation_logs').insertMany([
    { branch, surface: 'announcement', ruleId: 'url-restriction', action: 'flag', actorUsername: studentUsername, actorRole: 'student', reviewPending: true },
    { branch: 'other-campus', surface: 'profile', ruleId: 'harassment', action: 'reject', actorUsername: 'another.campus', actorRole: 'student', reviewPending: false },
  ].map(row => ({ ...row, createdAt: new Date(), matchedTerms: ['fixture-only'], textExcerpt: 'legacy private field' })))
  await audits.insertMany([term, oldTerm].map((scope, index) => ({
    ...scope, branch, studentUsername: 'fixture.dana', subjectCode: 'QA103', performedBy: professorUsername,
    performedAt: new Date(`${index ? '2026-03' : '2026-10'}-01T12:00:00Z`), period: 'prelim',
    action: 'save', oldValue: '82', newValue: '90', note: index ? 'Earlier-term entry' : 'Current-term entry',
  })))
  await db.collection('tasks').insertMany([
    [studentUsername, 'Assignment Alpha', 'Activity'],
    ['fixture.bob', 'Assignment Beta', 'Activity'],
    [studentUsername, 'Search Target Quiz', 'Quiz'],
  ].map(([studentUsername, title, type]) => ({
    branch, studentUsername, subjectCode: 'QA101', term, title, type, assignmentId: randomUUID(),
    dueDate: new Date(Date.now() + 7 * 86_400_000), postedDate: new Date(),
    submitted: true, submittedAt: new Date(), score: null, maxScore: 10, feedback: null,
  })))
}

async function signIn(username, role, viewport) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' })
  await context.route(url => url.origin !== origin, route => route.abort())
  await context.addInitScript(() => localStorage.setItem('aics_cookie_consent', 'essential'))
  const response = await context.request.post(origin + '/api/auth/login', { headers: { origin }, data: { username, password } })
  assert.equal(response.status(), 200, `Sign-in failed for the ${role} fixture`)
  assert.equal((await response.json()).role, role)
  return { context, page: await context.newPage(), home: `${origin}/portal/${branch}/${role}/${username}` }
}

async function waitForServer() {
  for (let attempt = 0; attempt < 45; attempt++) {
    assert.equal(server.exitCode, null, 'Next.js stopped before the test started.')
    try {
      const response = await fetch(origin + '/api/auth/session', { signal: AbortSignal.timeout(4000) })
      if (response.status === 401) return
    } catch {}
    await delay(500)
  }
  throw new Error('The local Next.js server did not become ready.')
}

const snapshot = code => subjects.find({ branch, code, academicYear: term.academicYear }).sort({ studentUsername: 1 }).toArray()

try {
  await mongo.connect()
  await seed()
  server = spawn(process.execPath, [resolve('node_modules/next/dist/bin/next'), ...(useProduction ? ['start'] : ['dev', '--webpack']), '-H', '127.0.0.1', '-p', String(port)], {
    env: { ...process.env, APP_ENV: 'development', NEXT_TELEMETRY_DISABLED: '1', MONGODB_URI: mongoUri, MONGODB_DB: database, AUTH_SECRET: randomBytes(32).toString('hex') },
    stdio: 'inherit',
  })
  await waitForServer()
  browser = await chromium.launch({ executablePath: process.env.WORKFLOW_TEST_CHROMIUM || undefined })
  const faculty = await signIn(professorUsername, 'faculty', { width: 390, height: 844 })
  const registrar = await signIn('fixture.registrar', 'admin')
  const student = await signIn(studentUsername, 'student', { width: 1280, height: 900 })
  const { page } = faculty
  const gradePage = faculty.home + '/grade-encoding'
  await page.goto(gradePage)
  const search = page.getByRole('textbox', { name: 'Search student' })
  const submitDialog = page.getByRole('dialog', { name: 'Submit grades?' })
  async function openSubmit(period, studentName) {
    await search.fill(studentName)
    await page.getByRole('group', { name: 'Grade period' }).getByRole('button', { name: period, exact: true }).click()
    await page.getByRole('button', { name: `Submit ${period} only` }).click()
    await submitDialog.getByText('Grade records to submit: 1', { exact: true }).waitFor()
  }
  async function confirmSubmit(status) {
    const response = page.waitForResponse(res => res.url().endsWith('/api/grades/submit'))
    await submitDialog.getByRole('button', { name: 'Submit 1', exact: true }).click()
    const result = await response
    assert.equal(result.status(), status)
    return result.json()
  }

  await openSubmit('Prelim', 'Alice Example')
  assert.equal((await confirmSubmit(200)).modifiedCount, 1)
  assert.deepEqual((await snapshot('QA101')).map(row => row.prelimStatus), ['submitted', 'draft'])
  const hidden = await student.context.request.get(origin + '/api/student')
  assert.equal((await hidden.json()).student.subjects[0].prelim, '-')
  const released = await registrar.context.request.post(origin + '/api/grades/release', {
    headers: { origin },
    data: { branch, subjectCode: 'QA101', ...term, period: 'prelim' },
  })
  assert.equal(released.status(), 200)
  const visible = await student.context.request.get(origin + '/api/student')
  assert.equal((await visible.json()).student.subjects[0].prelim, '90')
  assert.deepEqual((await snapshot('QA101')).map(row => row.prelimStatus), ['released', 'draft'])
  console.log('PASS #106 confirmed grade scope and faculty-to-registrar-to-student release')

  await openSubmit('Midterm', 'Carol Example')
  assert.equal((await confirmSubmit(200)).modifiedCount, 1)
  assert.equal((await snapshot('QA102'))[0].midtermStatus, 'submitted')
  console.log('PASS #107 Midterm submits independently of a released Prelim')

  await openSubmit('Finals', 'Carol Example')
  await submitDialog.getByRole('button', { name: 'Which period?' }).click()
  await submitDialog.getByRole('option', { name: 'All periods (Final Grade)' }).click()
  await submitDialog.getByText('Blank grades to submit as INC: 1', { exact: true }).waitFor()
  const before = await snapshot('QA102')
  await page.route('**/api/grades/submit', async route => {
    const data = { ...route.request().postDataJSON(), period: 'invalid-test-period' }
    await route.fulfill({ response: await route.fetch({ postData: data }) })
  }, { times: 1 })
  assert.equal((await confirmSubmit(400)).ok, false)
  assert.deepEqual(await snapshot('QA102'), before)
  assert.equal((await confirmSubmit(200)).modifiedCount, 1)
  const [finished] = await snapshot('QA102')
  assert.deepEqual([finished.prelimStatus, finished.midtermStatus, finished.finalsStatus, finished.finals, finished.finalGrade], ['released', 'submitted', 'submitted', 'INC', '53.40'])
  assert.equal(await audits.countDocuments({ branch, subjectCode: 'QA102', period: 'finals', action: 'submit', newValue: 'INC' }), 1)
  console.log('PASS #108 rejected request leaves the database intact and All periods respects existing statuses')

  await page.goto(gradePage)
  await search.fill('Dana Example')
  await page.getByRole('button', { name: 'Grade history for Dana Example in QA103', exact: true }).first().click()
  const history = page.getByRole('dialog', { name: 'Grade history' })
  await history.getByText(/2026-2027 1st Sem/).waitFor()
  await history.getByText('Note: Current-term entry', { exact: true }).waitFor()
  assert.equal(await history.getByText('Note: Earlier-term entry', { exact: true }).count(), 0)
  console.log('PASS #112 Grade History shows only the selected term')

  await page.goto(faculty.home + '/tasks')
  const drawer = page.getByRole('dialog')
  const submissions = title => page.getByText(title, { exact: true }).locator('../..').getByRole('button', { name: 'Submissions', exact: true })
  let sendAlpha
  let alphaRequested
  let alphaFinished
  const holdAlpha = new Promise(resolve => { sendAlpha = resolve })
  const alphaStarted = new Promise(resolve => { alphaRequested = resolve })
  const alphaDone = new Promise(resolve => { alphaFinished = resolve })
  await page.route('**/api/faculty/tasks/submissions?**', async route => {
    if (new URL(route.request().url()).searchParams.get('title') !== 'Assignment Alpha') {
      return route.continue()
    }
    alphaRequested()
    try {
      const response = await route.fetch()
      await holdAlpha
      await route.fulfill({ response })
    } catch {
      // Switching drawers can cancel the intercepted request.
    } finally {
      alphaFinished()
    }
  })
  await submissions('Assignment Alpha').click()
  await alphaStarted
  await drawer.getByRole('button', { name: 'Close', exact: true }).click()
  await submissions('Assignment Beta').click()
  await drawer.getByText('Bob Example', { exact: true }).waitFor()
  sendAlpha()
  await alphaDone
  await drawer.getByRole('heading', { name: /Assignment Beta/ }).waitFor()
  assert.equal(await drawer.getByText('Alice Example', { exact: true }).count(), 0)
  console.log('PASS #109 old submissions response cannot replace the active drawer')
  await drawer.getByRole('button', { name: 'Close', exact: true }).click()
  await page.route('**/api/faculty/tasks/submissions?**', route => route.fulfill({ status: 500, json: { ok: false } }), { times: 1 })
  await submissions('Assignment Beta').click()
  await drawer.getByRole('alert').getByText('Could not load submissions. Try again.').waitFor()
  assert.equal(await drawer.getByRole('status', { name: 'Loading submissions' }).count(), 0)
  await drawer.getByRole('button', { name: 'Retry' }).click()
  await drawer.getByText('Bob Example', { exact: true }).waitFor()
  console.log('PASS #110 failed submissions request displays an error and Retry recovers')

  await student.page.goto(student.home + '/academics?tab=tasks')
  await student.page.getByRole('group', { name: 'Filter by task type' }).getByRole('button', { name: 'Activity' }).click()
  await student.page.getByRole('combobox', { name: 'Search the portal' }).fill('Search Target Quiz')
  await student.page.getByRole('option').filter({ hasText: 'Search Target Quiz' }).click()
  const target = student.page.locator('[data-task-id]:visible').filter({ hasText: 'Search Target Quiz' })
  await target.waitFor()
  await student.page.waitForFunction(() => document.activeElement?.textContent?.includes('Search Target Quiz') && document.activeElement?.matches('[data-task-id]'))
  console.log('PASS #111 global search reveals and focuses the filtered task')

  await subjects.insertMany([
    subject('fixture.dana', 'QA102', { ...oldTerm, finalsStatus: 'submitted' }),
    subject('fixture.bob', 'QA102', { prelimStatus: null, midtermStatus: null, finalsStatus: null, gradeStatus: 'submitted' }),
  ])
  await registrar.page.setViewportSize({ width: 390, height: 844 })
  await registrar.page.goto(registrar.home + '/release-queue')
  const batchTrigger = registrar.page.getByRole('button', { name: 'Release all 2 periods for QA102, 2026-2027, 1st Sem' })
  await batchTrigger.click()
  const releaseDialog = registrar.page.getByRole('dialog', { name: 'Release submitted periods?' })
  const cancelRelease = releaseDialog.getByRole('button', { name: 'Cancel' })
  await cancelRelease.waitFor()
  await registrar.page.waitForFunction(() => document.activeElement?.textContent === 'Cancel')
  await registrar.page.keyboard.press('Escape')
  await releaseDialog.waitFor({ state: 'hidden' })
  assert.equal(await batchTrigger.evaluate(el => document.activeElement === el), true)
  await batchTrigger.click()
  await releaseDialog.getByText('Midterm', { exact: true }).waitFor()
  await releaseDialog.getByText('Finals', { exact: true }).waitFor()
  assert.equal((await subjects.findOne({ code: 'QA102', studentUsername: 'fixture.carol' })).midtermStatus, 'submitted')
  const releasedBatch = registrar.page.waitForResponse(res => res.url().endsWith('/api/grades/release') && res.request().method() === 'POST')
  const refreshedQueue = registrar.page.waitForResponse(res => new URL(res.url()).pathname === '/api/grades/release' && res.request().method() === 'GET')
  await releaseDialog.getByRole('button', { name: 'Confirm release' }).click()
  const batchResponse = await releasedBatch
  assert.equal(batchResponse.status(), 200)
  assert.match((await batchResponse.json()).message, /1 enrollment record/)
  assert.equal((await refreshedQueue).status(), 200)
  const updatedRows = await subjects.find({ code: 'QA102' }).toArray()
  const carol = updatedRows.find(row => row.studentUsername === 'fixture.carol')
  assert.deepEqual([carol.prelimStatus, carol.midtermStatus, carol.finalsStatus], ['released', 'released', 'released'])
  assert.equal(updatedRows.find(row => row.academicYear === oldTerm.academicYear).finalsStatus, 'submitted')
  assert.equal(updatedRows.find(row => row.studentUsername === 'fixture.bob').gradeStatus, 'submitted')
  const releasedAudits = await audits.find({ branch, subjectCode: 'QA102', studentUsername: 'fixture.carol', action: 'release' }).toArray()
  assert.deepEqual(releasedAudits.map(audit => audit.period).sort(), ['finals', 'midterm'])
  await batchTrigger.waitFor({ state: 'hidden' })
  await registrar.page.getByRole('row').filter({ hasText: oldTerm.academicYear }).waitFor()
  console.log('PASS bulk release confirms first, scopes subject and term, and audits each released period')

  await subjects.insertOne(subject('fixture.bob', 'QA104', { prelimStatus: 'submitted', finalsStatus: 'submitted' }))
  await registrar.page.reload()
  const uncertainBatch = registrar.page.getByRole('button', { name: 'Release all 2 periods for QA104, 2026-2027, 1st Sem' })
  await uncertainBatch.click()
  const uncertainRefresh = registrar.page.waitForResponse(res => new URL(res.url()).pathname === '/api/grades/release' && res.request().method() === 'GET')
  await registrar.page.route('**/api/grades/release', async route => {
    assert.equal(route.request().method(), 'POST')
    const response = await route.fetch()
    assert.equal(response.status(), 200)
    await route.abort('failed')
  }, { times: 1 })
  await releaseDialog.getByRole('button', { name: 'Confirm release' }).click()
  assert.equal((await uncertainRefresh).status(), 200)
  await releaseDialog.waitFor({ state: 'hidden' })
  await registrar.page.waitForFunction(() => document.activeElement?.textContent === 'Release Queue')
  const committedAfterDisconnect = await subjects.findOne({ code: 'QA104' })
  assert.equal(committedAfterDisconnect.prelimStatus, 'released')
  assert.equal(committedAfterDisconnect.finalsStatus, 'released')
  await uncertainBatch.waitFor({ state: 'hidden' })
  console.log('PASS bulk release refreshes and moves focus after a committed response is interrupted')

  const deniedLog = await faculty.context.request.get(origin + '/api/admin/moderation')
  assert.equal(deniedLog.status(), 403)
  const moderation = await registrar.context.request.get(origin + '/api/admin/moderation')
  assert.equal(moderation.status(), 200)
  const { entries } = await moderation.json()
  assert.equal(entries.length, 1)
  assert.equal(entries[0].account, studentUsername)
  assert.equal(entries[0].action, 'flag')
  assert.equal(Object.hasOwn(entries[0], 'matchedTerms') || Object.hasOwn(entries[0], 'textExcerpt'), false)
  await db.collection('moderation_logs').insertMany(Array.from({ length: 25 }, () => ({
    branch, surface: 'profile', ruleId: 'url-restriction', action: 'reject',
    actorUsername: studentUsername, actorRole: 'student', reviewPending: false, createdAt: new Date(),
  })))
  await registrar.page.setViewportSize({ width: 960, height: 600 })
  await registrar.page.goto(registrar.home + '/announcements')
  const logTrigger = registrar.page.getByRole('button', { name: 'Moderation log' })
  await logTrigger.click()
  const log = registrar.page.getByRole('dialog', { name: 'Moderation decisions' })
  const older = log.getByRole('button', { name: 'Older decisions' })
  await older.waitFor()
  for (const control of [log.getByRole('heading', { name: 'Moderation decisions' }), log.getByRole('button', { name: 'Close' })]) {
    const bounds = await control.boundingBox()
    assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= 600)
  }
  assert.equal(await log.locator('.admin-modal-body').evaluate(el => getComputedStyle(el).overflowY === 'auto' && el.scrollHeight > el.clientHeight), true)
  await older.click()
  await log.getByText('Review pending', { exact: true }).waitFor()
  await registrar.page.waitForFunction(() => document.activeElement?.textContent === 'Close')
  await registrar.page.keyboard.press('Escape')
  await log.waitFor({ state: 'hidden' })
  assert.equal(await logTrigger.evaluate(el => document.activeElement === el), true)
  console.log('PASS moderation viewer enforces role and branch, excludes legacy content, and restores focus')

  const image = await readFile(resolve('public/aics-campus.jpg'))
  const imageTitle = 'Closeout fixture announcement'
  const published = await registrar.context.request.post(origin + '/api/announcements/image', {
    headers: { origin },
    multipart: {
      announcement: JSON.stringify({ title: imageTitle, body: 'Check the notice for campus details.', category: 'academic', priority: 'normal' }),
      image: { name: 'campus.jpg', mimeType: 'image/jpeg', buffer: image }, imageAlt: 'Campus building',
    },
  })
  assert.equal(published.status(), 200)
  const created = await db.collection('announcements').findOne({ branch, title: imageTitle })
  assert.equal(created?.image?.alt, 'Campus building')
  const delivered = await student.context.request.get(origin + '/api/announcements/image?id=' + created._id)
  assert.equal(delivered.status(), 200)
  assert.equal(delivered.headers()['content-type'], 'image/webp')
  assert.ok((await delivered.body()).length > 0)
  await student.page.goto(student.home + '/academics?tab=subjects')
  const downloadPromise = student.page.waitForEvent('download')
  await student.page.getByRole('button', { name: 'Export PDF' }).click()
  const pdf = await downloadPromise
  assert.match(pdf.suggestedFilename(), /\.pdf$/i)
  assert.equal((await readFile(await pdf.path())).subarray(0, 5).toString(), '%PDF-')
  console.log('PASS announcement image upload and delivery, and student PDF export')

  for (const [session, key] of [[faculty, 'roster'], [registrar, 'directory']]) {
    const previous = await (await session.context.request.get(origin + '/api/onboarding/state')).json()
    assert.equal(previous.version, 2)
    assert.equal(previous.values[key], true)
    assert.equal(previous.preferences.welcomeSeen, true)
  }
  await student.page.goto(student.home + '/help')
  await student.page.getByRole('heading', { name: 'Your student guides have been updated' }).waitFor()
  const previousStudent = await (await student.context.request.get(origin + '/api/onboarding/state')).json()
  assert.equal(previousStudent.values.profile, true)
  await student.page.getByRole('button', { name: 'Dismiss update' }).click()
  await student.page.getByRole('heading', { name: 'Your student guides have been updated' }).waitFor({ state: 'hidden' })
  console.log('PASS returning staff state carries forward and student tour notice preserves progress')

  for (const [role, { username, completion, steps }] of Object.entries(roleSpecs)) {
    const guide = await signIn(username, role, { width: 320, height: 480 })
    await guide.page.goto(guide.home)
    const welcome = guide.page.getByRole('dialog', { name: /Welcome to AICS/ })
    await welcome.waitFor()
    await guide.page.waitForFunction(() => document.querySelector('[data-onboarding-panel=welcome]')?.contains(document.activeElement))
    assert.equal(await welcome.evaluate(el => getComputedStyle(el).animationName), 'none')
    await welcome.getByRole('button', { name: 'Show me around' }).click()
    const tour = guide.page.locator('[data-tour-overlay]')
    const spotted = tour.locator('[data-tour-spotlight]')
    const next = tour.getByRole('button', { name: 'Go to the next tour step', exact: true })
    const back = tour.getByRole('button', { name: 'Go back to the previous tour step', exact: true })
    const finish = tour.getByRole('button', { name: 'Finish the guided tour', exact: true })
    async function checkStep(title) {
      await tour.getByRole('heading', { name: title, exact: true }).waitFor()
      await spotted.waitFor({ timeout: 10000 }).catch(async error => {
        const location = await guide.page.evaluate(() => ({
          path: window.location.pathname, scrollY,
          target: document.querySelector('[data-tour=admin-directory]')?.getBoundingClientRect().toJSON(),
          header: document.querySelector('.portal-topbar-layout')?.getBoundingClientRect().toJSON(),
        }))
        const disposition = await tour.getAttribute('data-disposition')
        throw new Error(`${role} · ${title} has no spotlight (${disposition}) at ${JSON.stringify(location)}`, { cause: error })
      })
      await guide.page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth, null, { timeout: 4000 }).catch(error => {
        throw new Error(role + ' · ' + title + ' overflows the short phone viewport', { cause: error })
      })
      const bounds = await (await finish.isVisible() ? finish : next).boundingBox()
      assert.ok(bounds && bounds.y >= 0 && bounds.y + bounds.height <= 481, title + ' actions fit the short phone')
    }
    await checkStep(steps[0])
    await next.click()
    await checkStep(steps[1])
    await back.click()
    await checkStep(steps[0])
    await guide.page.keyboard.press('Escape')
    await tour.waitFor({ state: 'hidden' })
    await guide.page.goto(guide.home + '/help')
    const replay = guide.page.getByRole('button', { name: 'Replay guided tour' })
    await replay.click()
    for (const [index, title] of steps.entries()) {
      await checkStep(title)
      if (index < steps.length - 1) await next.click()
    }
    const finishedTour = guide.page.waitForResponse(res => res.url().endsWith('/api/onboarding/state')
      && res.request().method() === 'PATCH' && res.request().postDataJSON().updates?.[completion] === true)
    await finish.click()
    await tour.waitFor({ state: 'hidden' })
    await guide.page.waitForFunction(() => document.activeElement?.textContent?.includes('Replay guided tour'))
    assert.equal((await finishedTour).status(), 200)
    const progress = guide.context.request.get(origin + '/api/onboarding/state')
    await guide.page.getByRole('button', { name: 'Resume Getting started' }).click()
    await guide.page.waitForFunction(() => document.activeElement?.id === 'getting-started-title')
    const dismiss = guide.page.getByRole('button', { name: 'Dismiss checklist' })
    const dismissed = guide.page.waitForResponse(res => res.url().endsWith('/api/onboarding/state')
      && res.request().method() === 'PATCH' && res.request().postDataJSON().preferences?.checklistDismissed === true)
    await dismiss.click()
    assert.equal((await dismissed).status(), 200)
    await guide.page.reload()
    const restored = await guide.context.request.get(origin + '/api/onboarding/state')
    assert.equal((await restored.json()).preferences.checklistDismissed, true)
    await guide.page.getByRole('heading', { name: 'Getting started', exact: true }).waitFor({ state: 'hidden' })
    const saved = await (await progress).json()
    assert.equal(saved.values[completion], true)
    for (const { completion: other } of Object.values(roleSpecs)) if (other !== completion) assert.equal(Object.hasOwn(saved.values, other), false)
    assert.equal(saved.preferences.welcomeSeen, true)
    await guide.context.close()
    console.log('PASS ' + role + ' welcome, all mobile guide steps, replay, focus, reduced motion and separate persisted checklist')
  }

  if (process.env.WORKFLOW_TEST_TIMING === '1') {
    assert.ok(useProduction, 'Use a production build for the timing diagnostic.')
    await student.page.goto(student.home + '/help')
    for (let run = 1; run <= 3; run++) {
      const samples = []
      for (let cycle = 0; cycle < 4; cycle++) {
        await student.page.getByRole('button', { name: 'Replay guided tour' }).click()
        await student.page.locator('[data-tour-spotlight]').waitFor()
        for (let advance = 0; advance < 7; advance++) {
          const sample = await measureAdvance(student.page, { completionTarget: 'student-tour-replay' })
          if (cycle > 0) samples.push({ run, ...sample })
          await delay(200)
        }
      }
      const result = summarizeOrdinaryTimingRun(samples)
      console.log('Linux timing diagnostic', JSON.stringify({ run, viewport: '1280×900', browser: browser.version(), ...result, samples }))
    }
  }
} finally {
  await browser?.close()
  if (server && server.exitCode === null && server.signalCode === null) {
    const stopped = once(server, 'exit')
    server.kill()
    await stopped
  }
  try {
    await db.dropDatabase()
  } finally {
    await mongo.close()
  }
}
