# Agent directives

## Planning (before any task)
- Read plan.md, architecture.md, questions.md and answers.md before starting.
- If any open question in questions.md blocks the task, write the blocker under the task in tasks.md and stop.
- Never start work that contradicts an architecture decision already recorded.

## Coding rules
- Work on a branch named `task/<number>-<slug>`. Never merge, never touch `main`.
- Use local git only. No remotes, no push.
- A task counts as done only if `. ~/tools/env.sh && cd ~/talkin-app/backend && mvn -B verify` passes with its new tests AND all existing tests still pass.
- Every task ships new tests covering its done-when condition. No exceptions.
- Changes to wallet, payments, auth or security stop at status `review` and wait for the owner. Do not mark them done.
- No secrets in code, config, tests or commit messages. Read them from environment variables.
- Keep comments minimal. Comment only non-obvious intent; rationale goes in the commit message.
- One task at a time. Keep diffs small and limited to the task.
- Never commit anything from design/ (wireframes, screenshots).

## When blocked
- Write the reason under the task in tasks.md and stop.
- If a question is missing from questions.md, add it there first.
