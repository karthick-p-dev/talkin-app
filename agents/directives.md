# Agent directives

- Work on a branch named `task/<number>-<slug>`. Never merge, never touch `main`.
- Use local git only. No remotes, no push.
- A task counts as done only if `cd backend && mvn -B verify` passes with its new tests.
- Changes to wallet, payments, auth or security stop at status `review` and wait for the owner. Do not mark them done.
- No secrets in code, config, tests or commit messages. Read them from environment variables.
- Keep comments minimal. Comment only non-obvious intent.
- One task at a time. Keep diffs small and limited to the task.
- If blocked, write the reason under the task in `tasks.md` and stop.
