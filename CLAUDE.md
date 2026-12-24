# Lahza

Educational Instagram clone for an exam (deadline 2026-12-26). Next.js (React) site in `frontend/`, Node.js API in `backend/`, TypeScript, PostgreSQL + Prisma. Check UI changes in the browser.
Type: web · base branch: `main` · client-facing language: `tg`.
The flow (idea → TZ → spec → plan → build → verify → archive) lives in the `aw` plugin; see `docs/WORKFLOW.md`.

## Language
Talk to the user and write TZ, specs, plans, reports and PR bodies only in Tajik (Cyrillic). Code and identifiers are in English.

## Commands
The root `package.json` with these scripts is created in feature 001.
Source of truth is `workflow.config.json`, not this file.
- typecheck: `npm run typecheck`
- lint: `npm run lint`
- test: `npm run test`
- build: `npm run build`

## Hard rules (and why)
- Never edit `workflow.config.json`, `.env*`, `dist/`, `docs/WORKFLOW.md` by hand — config is the user's decision, the rest is secret or generated.
- Code is written only on a `work/…` or `fix/…` branch with an approved plan — otherwise the approval is bypassed.
- Never approve a spec, plan or TZ on the user's behalf — only the user approves. The hook recognises only the words «утверждаю», `approve` or `go`; ask for one of them.
- Never invent business rules or answers for the client; ask, or mark `[ASSUMPTION]` — a guess in the TZ becomes a bug later.
- Secrets live in environment variables; `.mcp.json` and settings hold `${ENV_VAR}` references only.
- Every behaviour change has a test named `[NNN-ACn] …` — evidence is checked by ID.
- Do not push, merge or change GitHub settings without an explicit "go".

## Where to find what
- Current state: `PROGRESS.md` and `changes/NNN-*/` (spec.md, plan.md, evidence.md).
- Client requirements: `tz/TZ.md`, `tz/features.md`, `tz/discovery.md` (made by the project skill `/discovery`, not `/aw:discover`); raw client input in `tz/inputs/`.
- Truth about the system: `specs/<capability>.md`. Why something was decided: `docs/adr/`.
- Finished changes: `changes/archive/` (grep only).
- Area-specific rules: a `CLAUDE.md` inside that folder.

## Compact instructions
When compacting, keep: the active change (NNN and its status), the current task (Tn) and its ACs, the failing tests and
their output lines, and the decisions made this session (with the reason). Drop file dumps and exploration logs.
