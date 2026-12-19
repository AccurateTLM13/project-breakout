---
description: Execute a Project Breakout goal in an isolated worktree, delegating bounded single-file tasks to ember-worker
agent: build
model: opencode/deepseek-v4.1-flash-free
---

$ARGUMENTS

## Strict guardrails (zero exceptions)

a) **Worktree isolation first:** Immediately create the requested Git worktree and branch from HEAD and execute ALL subsequent reads, edits, builds, and tests exclusively inside that worktree path — never in the parent directory.
b) **Delegate bounded work:** Delegate bounded, single-file implementation tasks to `@ember-worker` via the Task tool while keeping system architecture, multiplayer state separation, multi-file wiring, and build verification in the main session.
c) **Core loop first, multiplayer boundary strict:** Prove the core playable game loop first before building menus or tournament brackets, and keep future multiplayer strictly to deterministic simulation/state separation without dummy sockets or lobby boilerplate.
