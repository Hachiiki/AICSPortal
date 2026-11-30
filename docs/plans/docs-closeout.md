# Development audit closeout

The docs audit identified gaps in role onboarding, the grade release queue, verification, and the accuracy of development records. This PR addresses the development work and records the evidence for each remaining decision or operational item.

- Reuse the existing guide and checklist for faculty and admin. Verify replay, role isolation, keyboard, reduced motion, and short mobile views with test accounts.
- Add the subject-and-term release action to the admin queue using the existing audited release endpoint. Verify pending periods, confirmation, and refresh behavior.
- Recheck existing mobile onboarding and upgrade coverage. Verify announcement images and PDF exports using fixture data. Preserve the Phase 2 measurement history and record which operating-system-specific results can be reproduced.
- Reconcile theme, UI/UX, environment, rate-limit, and CI documentation with the current branch.
- Record what still requires production evidence, native-speaker review, a moderation workflow decision, or a campus attendance source.

Run lint, typecheck, the production build, relevant tests, and independent reviews against the final PR. Production operations need their own verified deployment evidence. The final PR stays open for maintainer review.
