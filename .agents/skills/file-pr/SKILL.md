---
name: file-pr
description: File a concise pull request. Use when the user asks to file, open, or create a PR.
---

# File PR

Adapted from [Theo's tstack](https://github.com/t3dotgg/tstack/blob/11e37a74d0a6868c121cd0910ab2b3bd9873b92a/skills/file-pr/SKILL.md). See [LICENSE.txt](LICENSE.txt).

Follow [the portal's branch and PR workflow](../../../CLAUDE.md#6-workflow-and-boundaries).
Check for an existing PR for this branch and update it when one exists. Review
the diff against the actual PR base. Use `main-full-dev` for development work.
Use `main` only for a separately authorized production port cut from `main`.

PR titles usually become commit messages, so follow the repository's title
conventions. Look at recently merged PRs and Git history for examples. Prefer a
concise, human-readable title that explains why the change matters:

BAD

> ❌ perf(server): negotiate permessage-deflate on the websocket

GOOD

> ✅ perf(server): cut websocket frame size by 70%+ with gzipping

Open the description with a simple explanation of the problem based on the
user's original prompt, then briefly explain the solution. Do not lead with an
implementation inventory:

BAD

> ❌ Removed implicit workspace carry-over from every "new thread" entry point (cmd+n / cmd+shift+o, sidebar v1/v2 buttons, command palette). New threads inherit only the project from context; branch, worktree, and env mode always come from the configured defaults. Deleted buildContextualThreadOptions, startNewThreadInProjectFromContext, and the v1 sidebar's seed-context machinery.

GOOD

> ✅ My "new worktree" default was ignored when starting new threads on existing worktrees. Super unintuitive. Now your preferences always apply.

End the description with the public model name and harness that made the
changes, for example `Created with <model> in <harness>.` Include subagent
models that wrote part of the change. Use the model name the harness reports.
If model identity is unavailable, name the harness without guessing a model.

Before submission, check the title, description, quotes, and attachments for
secrets and private details.

For portal feature work and planned stack upgrades, open the draft PR after
the planning commit and mark it ready after verification, as required by
the project workflow. Honor the user's requested draft status for other
work. Use the GitHub connector or `gh pr create`. If the CLI hits its
GraphQL rate limit, use the connector or the REST endpoint
`POST /repos/<owner>/<repo>/pulls` with the same base, head, and draft status.
If the user also asked for monitoring, follow the
[upstream babysit-pr guidance](https://github.com/t3dotgg/tstack/blob/11e37a74d0a6868c121cd0910ab2b3bd9873b92a/skills/babysit-pr/SKILL.md) with the available GitHub tools.

Do not post a follow-up PR comment unless it serves the user's request. When a
comment is authorized, use the
[upstream leaving-pr-comments guidance](https://github.com/t3dotgg/tstack/blob/11e37a74d0a6868c121cd0910ab2b3bd9873b92a/skills/leaving-pr-comments/SKILL.md).
