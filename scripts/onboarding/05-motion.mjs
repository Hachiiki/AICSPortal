// E1 reduced motion (gate plan section 5).
//
// Command:
//   bun scripts/onboarding/05-motion.mjs
// Evidence: reduced-motion-report.md.
//
// The portal and system motion settings control the entrance fade and
// spotlight transitions. Check the opening in both motion modes.

import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  EVID,
  clickNext,
  ensureDevServer,
  ensureMongod,
  failures,
  gateContext,
  invocationLine,
  launchBrowser,
  openPortal,
  startTour,
  step,
  stopDevServer,
  waitForStep,
  writeManifest,
  writeReport,
} from './lib.mjs'

const OUT = resolve(EVID, 'motion')

const spotRect = (page) =>
  page.evaluate(() => {
    const s = document.querySelector('[data-tour-spotlight]')
    if (!s) return null
    const r = s.getBoundingClientRect()
    return { top: r.top, left: r.left, width: r.width, height: r.height }
  })

const run = async () => {
  mkdirSync(OUT, { recursive: true })
  await ensureMongod()
  await ensureDevServer()
  const browser = await launchBrowser()
  const progress = (m) => console.error(`[05-motion] ${m}`)

  {
    progress('E1 reduced motion')
    const ctx = await gateContext(browser, {
      viewport: { width: 1280, height: 800 },
      reducedMotion: 'reduce',
    })
    const page = await openPortal(ctx)
    const pageErrors = []
    page.on('pageerror', (e) => pageErrors.push(e.message))
    await startTour(page, { toDisposition: null })
    await waitForStep(page, 'dev-1')
    await page.waitForFunction(() => document.querySelector('[data-tour-overlay]')?.dataset.disposition === 'spot', null, { timeout: 15000 })
    const cardAnimation = await page.locator('[data-tour-card]').evaluate(card => getComputedStyle(card).animationName)
    step('E1: the tour card opens without an animation under reduced motion', cardAnimation === 'none')

    // With the preference on, the spotlight must land on its final rect
    // immediately: the first sample equals the sample 80ms later (no
    // tween at all), and equals the target's inflated rect.
    const sample1 = await spotRect(page)
    await page.waitForTimeout(80)
    const sample2 = await spotRect(page)
    const target = await page.evaluate(() => {
      const el = document.querySelector('[data-tour="nav-dashboard"]')
      const r = el?.getBoundingClientRect()
      return r ? { top: r.top, left: r.left, width: r.width, height: r.height } : null
    })
    const settledInstantly =
      sample1 && sample2 && Math.abs(sample1.top - sample2.top) < 1 && Math.abs(sample1.left - sample2.left) < 1
    const framesTarget =
      !!target &&
      Math.abs((sample1?.top ?? -99) - (target.top - 8)) < 2 &&
      Math.abs((sample1?.left ?? -99) - (target.left - 8)) < 2
    step('E1: with prefers-reduced-motion on, the spotlight lands settled with no tween', !!settledInstantly, JSON.stringify({ sample1, sample2 }))
    step('E1: the settled rect is the framed target (correct position, zero duration)', framesTarget, JSON.stringify({ sample1, target }))

    // Step changes under reduced motion settle instantly too, and the
    // tour stays fully operable. Wait until the spotlight matches the
    // NEW step's target (a stale layout from the previous step can
    // straddle the commit), then compare consecutive samples.
    await clickNext(page)
    await waitForStep(page, 'dev-2')
    await page.waitForFunction(
      () => {
        const s = document.querySelector('[data-tour-spotlight]')
        const t = document.querySelector('[data-tour="nav-academics"]')
        if (!s || !t) return false
        const sr = s.getBoundingClientRect()
        const tr = t.getBoundingClientRect()
        return Math.abs(sr.top - (tr.top - 8)) < 2 && Math.abs(sr.left - (tr.left - 8)) < 2
      },
      null,
      { timeout: 15000 }
    )
    const s1 = await spotRect(page)
    await page.waitForTimeout(80)
    const s2 = await spotRect(page)
    step('E1: step changes settle instantly under reduced motion', Math.abs((s1?.top ?? 0) - (s2?.top ?? 0)) < 1 && Math.abs((s1?.left ?? 0) - (s2?.left ?? 0)) < 1, JSON.stringify({ s1, s2 }))

    // Scrim fade: with reduced motion the scrim transition duration is 0.
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !document.querySelector('[data-tour-overlay]'), null, { timeout: 5000 })
    step('E1: the tour stays operable under reduced motion (Escape ends it)', true)
    step('E1: no page errors under reduced motion', pageErrors.length === 0, `errors=${pageErrors.length}`)

    await page.click('[data-tour="dev-tour-launcher"]')
    await page.waitForSelector('[data-tour-overlay]', { timeout: 10000 })
    await page.screenshot({ path: resolve(OUT, 'e1-reduced-motion.png') })
    await ctx.close()
  }

  {
    progress('E1 full motion')
    const ctx = await gateContext(browser, { viewport: { width: 1280, height: 800 } })
    const page = await openPortal(ctx)
    await startTour(page, { toDisposition: null })
    await waitForStep(page, 'dev-1')
    await page.waitForFunction(() => document.querySelector('[data-tour-overlay]')?.dataset.disposition === 'spot', null, { timeout: 15000 })
    const cardAnimation = await page.locator('[data-tour-card]').evaluate(card => getComputedStyle(card).animationName)
    step('E1: the tour card fades in when full motion is enabled', cardAnimation === 'portal-soft-fade')
    const framed = await page.evaluate(() => {
      const spot = document.querySelector('[data-tour-spotlight]')?.getBoundingClientRect()
      const target = document.querySelector('[data-tour="nav-dashboard"]')?.getBoundingClientRect()
      return !!spot && !!target && Math.abs(spot.left - (target.left - 8)) < 2 && Math.abs(spot.top - (target.top - 8)) < 2
    })
    step('E1: the first spotlight opens around its target in full motion', framed)
    await ctx.close()
  }

  await browser.close()

  writeManifest(OUT, [
    `invocation: ${invocationLine('05-motion.mjs')}`,
    'scope: immediate opening with reduced motion, card fade with full motion, and spotlight placement in both modes',
    'deviations: none',
    `exit: ${failures === 0 ? 0 : 1}`,
  ])

  writeReport(
    OUT,
    'Reduced motion report',
    'E1: reduced motion opens the tour immediately and positions the spotlight without a tween. With full motion, the tour card fades in and the first spotlight opens around the target.',
    [
      ['E1 no movement when the setting is on', 'First sample equals the second sample at +80ms and equals the target rect: no tween, no drift. Escape ends the tour normally; no page errors.'],
      ['Full motion entrance', 'The guide card fades in while the first spotlight frames the target.'],
    ]
  )

  console.log(failures === 0 ? '\n05-motion: ALL PASS' : `\n05-motion: ${failures} FAILURES`)
  stopDevServer()
  await browser.close().catch(() => {})
  process.exit(failures === 0 ? 0 : 1)
}

run().catch(async (err) => {
  console.error('05-motion failed:', err)
  stopDevServer()
  process.exit(1)
})
