---
name: full-stop
description: Use when the user explicitly requests full stop for a task or invokes $full-stop.
---

# Full Stop

Adapted from [Theo's tstack](https://github.com/t3dotgg/tstack/blob/11e37a74d0a6868c121cd0910ab2b3bd9873b92a/skills/full-stop/SKILL.md). See [LICENSE.txt](LICENSE.txt).

Read [full-send](../full-send/SKILL.md). Follow its branch, proof, review,
and monitoring steps through the handoff. A request for full stop authorizes
that work. Leave the merge to the user. If the task request invokes both
workflows, follow full stop.

## No merging

Commit and push updates on the task branch under the portal's branch rules.
Keep the PR out of the merge queue and leave auto-merge disabled. Never
merge the PR, push directly to its base, or delegate those actions.

Check the task PR for auto-merge or a queue entry before work and before
each push. Disable auto-merge or remove the task PR from the queue if needed.
Report those changes. If you cannot prevent automatic merging, report the
blocker before proceeding.

## Stop at the gate

Use full-send's merge gate as the readiness check. Replace its merge and
final report steps with a handoff. Proof and review must cover the final diff;
recheck behavior changes and meaningful conflict fixes before handoff.

Fetch the target branch and check the live PR's head, base, checks, reviews,
and mergeability. Confirm it is open, not a draft, and not set to merge
without the user. If someone else merged it, report that instead.

- **Ready to merge:** the merge gate passes. Leave the PR open and unmerged.
- **Waiting for required approval:** only human approval remains. Confirm
  that this is the actual blocker.
- **Blocked:** explain what prevents readiness, what you tried, and what is
  needed. Follow full-send's rules for asking the user.

In T3 Code, call `unwatch_pull_request` before the handoff or a question.
Report the PR link, final head, verdict, proof, reviewer outcome, and remaining
risks. State whether the PR is still open and unmerged.
