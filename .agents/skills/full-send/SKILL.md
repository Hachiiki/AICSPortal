---
name: full-send
description: Use when the user explicitly requests full send for a task or invokes $full-send.
---

# Full Send

Adapted from [Theo's tstack](https://github.com/t3dotgg/tstack/blob/11e37a74d0a6868c121cd0910ab2b3bd9873b92a/skills/full-send/SKILL.md). See [LICENSE.txt](LICENSE.txt).

When the user explicitly invokes this workflow for a task, carry that task
through verification and merge. Follow [the portal's branch and PR workflow](../../../CLAUDE.md#6-workflow-and-boundaries).
For a development PR, the request authorizes merging into `main-full-dev`
after the merge gate passes. Production release to `main` requires a separate
explicit release request and the portal's production port workflow. Use ordinary
pushes and preserve branch history.

## Testing permission

Run the authorized checks that directly verify the change and list them in
the report. Follow the project's required commands, fixtures, environments,
and any applicable approval requirements. Use development or test data for
checks that write data.

## Steps

1. **Start the work.** For feature work or stack upgrades, branch from
   `main-full-dev` and open the planning draft PR before implementation.
   Complete the requested change.
2. **Prove it.** Get proof for every change you made. See "Proof".
3. **Get feedback.** Follow the [upstream sol-loop guidance](https://github.com/t3dotgg/tstack/blob/11e37a74d0a6868c121cd0910ab2b3bd9873b92a/skills/sol-loop/SKILL.md)
   where supported and allowed. Report any unavailable independent review and
   keep any required reviews in the merge gate.
4. **File or update the PR** with [file-pr](../file-pr/SKILL.md). Sync the PR
   branch with its actual base without rewriting published history. Include
   the checks you ran in the description and mark the draft ready when applicable.
5. **Monitor the PR.** Follow the [upstream babysit-pr guidance](https://github.com/t3dotgg/tstack/blob/11e37a74d0a6868c121cd0910ab2b3bd9873b92a/skills/babysit-pr/SKILL.md).
   Use a supported watcher, or use GitHub checks and reviews directly when
   that watcher is unavailable. Fix in-scope findings and verify each fix before pushing.
6. **Merge** when the merge gate passes.
7. **Report** in your final message: the PR link, the merge commit, your proof,
   and each decision you made for the user.

Stay active until GitHub confirms the merge or a blocker needs the user.
When using T3 Code's PR watcher, call `unwatch_pull_request` before handing off.

## Proof

Proof is evidence you observed yourself in this session: command output, a
reproduction, a screenshot. Use the most direct proof the change allows:

- Reproduce the original failure, apply the fix, then watch the same
  reproduction pass.
- Run the checks that the repo's CI runs (typecheck, lint, tests).
- Add one focused test that fails without the fix, when the behavior has none
  and the repo has a test setup.
- For UI and runtime behavior, run the app and look at the change. Green mocked
  tests do not prove that the user experience works. Attach screenshots to the
  PR when they help and you have a way to upload them.

When you cannot find a way to prove a change, you do not have full confidence.
Ask the user.

## Merge gate

Full confidence means all of these are true on the latest commit:

- Your proof covers every change in the diff.
- Required checks are green.
- Review bots have finished, and each finding is fixed or dismissed with a
  written reason.
- No human review still requests changes.
- The branch is up to date with the PR base, and GitHub reports it as mergeable.

Merge with the method the repo uses. Check the allowed methods and recent merged
PRs. If the repo uses a merge queue or auto-merge, stay until GitHub reports the
PR as merged. Respect branch protection and any required human approval.

## Asking the user

A question in a normal message goes unseen, and the thread looks done. To ask
the user something, use the harness's question tool so the thread shows that
it is waiting: `AskUserQuestion` in Claude Code, `request_user_input` in Codex,
or the question tool your harness has. Put all the context in the question:
the PR link, what blocks you, and the options with your recommendation first.

Ask only when you cannot continue alone:

- You cannot prove the change.
- The merge gate cannot pass, and you cannot fix that yourself.
- The next step is outside the grant above: deleting data, touching production,
  changing things outside the repo or closing another PR.
- The goal is ambiguous in a way that changes the result.
- Another PR makes this one obsolete.

Decide everything else yourself with sensible defaults, and list those decisions
in the report.

If no question tool is available, or the tool returns no answer, take the safe
path: leave the PR open and unmerged, and start your final message with the
question.
