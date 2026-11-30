# Development audit closeout

The docs audit identified gaps in role onboarding, the grade release queue, verification, and the accuracy of development records. This PR addresses the development work and records the evidence for each remaining decision or operational item.

- Reuse the existing guide and checklist for faculty and admin. Verify replay, role isolation, keyboard, reduced motion, and short mobile views with test accounts.
- Add the subject-and-term release action to the admin queue using the existing audited release endpoint. Verify pending periods, confirmation, and refresh behavior.
- Recheck existing mobile onboarding and upgrade coverage. Verify announcement images and PDF exports using fixture data. Preserve the Phase 2 measurement history and record which operating-system-specific results can be reproduced.
- Reconcile theme, UI/UX, environment, rate-limit, and CI documentation with the current branch.
- Record what still requires production evidence, native-speaker review, a moderation workflow decision, or a campus attendance source.

Run lint, typecheck, the production build, relevant tests, and independent reviews against the final PR. Production operations need their own verified deployment evidence. The final PR stays open for maintainer review.

## Verification recorded on 2026-11-30

- The Node 26 production build passed. Lint reported 21 warnings and no errors. Type checking passed. Bun executed 232 tests with zero failures across `src` and `scripts`. The locked npm audit reported zero known vulnerabilities.
- Fifteen production-build browser scenarios passed using headless Chromium 158 and a disposable MongoDB 7 database. The welcome and all spotlight steps for student, faculty and admin passed at 320 × 480, including Escape, replay, focus, checklist dismissal across reload, and the reduced-motion welcome animation check. Returning staff kept existing checklist progress. The returning student notice dismissed without changing completed steps during the browser session.
- The grade queue confirmed and audited exact periods, left another term and legacy-only rows unchanged, and refreshed after an interrupted response. Moderation restricted access by role and campus, omitted legacy text, and kept the header and footer in view with a 25-entry log at 960 × 600. Announcement image upload and WebP delivery passed, and the student export downloaded a valid PDF.
- The five-index migration ran twice on the same disposable database. The second run kept the same five index definitions.
- The Linux student timing diagnostic recorded p95 of **76.4, 73.6, and 80.2 ms** for three series of 21 ordinary advances. Each series used the same returning student context after its own warm-up. [Raw samples and exact source tree](../done/qa_evidence/ui-ux/onboarding/docs-closeout-2026-11-30/timing.json)

## Work that needs separate evidence or an owner decision

| Item | Status |
| --- | --- |
| Phase 2 Windows evidence | The original Rule 2 gate result and Rule 3 long-task attribution remain open under the historical Windows criteria. Rule 4b Windows retainer ownership remains inconclusive. [Phase 2 inventory](../onboarding-phase2-delivery-inventory.md) |
| Native-speaker moderation review and log retention | The seven review checks remain open. The viewer is read-only and retention still needs a school decision. [Review checklist](../moderation-filipino-review.md) |
| Campus entry and exit | The owner confirmed that there is no source to connect. The In/Out control stays disabled. [Interaction plan](../student-faculty-interaction-plan.md#completed-log) |
| Production credentials and providers | Production inventory and demo rotation status, Atlas index rollout, real Resend delivery and signed Cloudinary uploads need operator evidence. [Audit release](https://github.com/Hachiiki/AICSPortal/pull/104) · [Performance release](https://github.com/Hachiiki/AICSPortal/pull/120) · [Security release](https://github.com/Hachiiki/AICSPortal/pull/117) |
