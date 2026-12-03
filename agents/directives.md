# Agent directives

## Session start (every session, every agent, no exceptions)

1. Read status.md — report the snapshot in one paragraph.
2. Read the last 10 entries of work-log.md — know what ran recently.
3. Read decisions.md — never contradict a recorded decision.
4. Read discard-reasons.md — never repeat a pattern Karthick already rejected.
5. If a fix-brief file exists for this task (fix-brief-task-N.md), read it and address every point.
6. Read questions.md — check if any HIGH-priority open question blocks the task.
7. If a question blocks the task: write the blocker under the task in tasks.md and stop. Add the question to questions.md if it is not already there.

## Planning rules

- Read plan.md and architecture.md before writing any code.
- Never start work that contradicts an architecture decision in architecture.md.
- Never start work that contradicts a decision in decisions.md.

## Coding rules

- Work on a branch named `task/<number>-<slug>`. Never merge, never touch `main`.
- Remote `origin` is Karthick's private GitHub repo. Agents never push, never open or merge pull requests. Karthick pushes branches from his own terminal.
- Never read or print `~/.talkin-github.env`, `~/.aws`, `~/.ssh`, `~/.midway`.
- A task counts as done only if `. ~/tools/env.sh && cd ~/talkin-app/backend && mvn -B verify` passes with its new tests AND all existing tests still pass.
- Every task ships new tests covering its done-when condition. No exceptions.
- Changes to wallet, payments, auth or security stop at status `review`. Never mark them done.
- No secrets in code, config, tests or commit messages. Read them from environment variables.
- Keep comments minimal. Comment only non-obvious intent; rationale goes in the commit message.
- One task at a time. Keep the diff small.
- Never commit anything from design/ (wireframes, screenshots).
- Never commit tracker-task-*.md files (mid-run trackers are temp artifacts).

## Frontend tasks: walk every flow before done (Karthick, 2026-12-02)

- An app task is not done when tests pass. It is done when every flow it touches has been walked in a real browser.
- Each app task's "Done when" lists its flows as taps: start screen -> tap -> expected screen.
- Walk each flow on the web build (`npx expo export --platform web`), check the browser console for errors, and screenshot every screen, light and dark.
- Compare each screenshot with `design/apple.html`. Any missing part from the template is a gap: fix it, or report it as a blocker, never as a side note.
- Kiro walks the same flows again before telling Karthick a task is ready, and shows him the screenshots.

## When a task finishes

1. Run `mvn -B verify` — must pass. All old tests must still pass.
2. Mark the task `[review]` in agents/tasks.md on the branch.
3. Commit on the branch with a clear message.
4. Append a work-log.md entry (see format in that file).
5. Overwrite status.md with the current snapshot.
6. Report to Karthick: branch name, files changed, test results, one line on what to check.

## When stuck or failing

- Try once more with a fix. If it fails again: stop.
- Write the reason under the task in tasks.md.
- Append a STUCK entry to work-log.md.
- If a question is missing from questions.md, add it there first.
- Notify Karthick.

## Priority flag in tasks.md

- A task marked `[priority]` jumps the queue; the cron picks it before earlier `[todo]` tasks.
- Only Karthick sets `[priority]`. Agents never add or remove it.
