---
name: project-tailoring
description: Playbook for personalizing the AgentSmith swarm to a specific project - a question bank plus rules for disabling and tuning agents from the answers. Use when running the project-intake agent, onboarding the swarm into a repo, or re-tightening it after the stack changes.
---

# Project Tailoring

## Purpose

Take a generic swarm and make it fit one project: decide which domains/roles are
in play, capture the stack and constraints once, and push that context into the
agents so every future run is tight instead of generic.

## Question Bank

Ask only what the repo can't already tell you. **First auto-detect** from:

- Manifests: `package.json`, `pyproject.toml`/`requirements.txt`, `Cargo.toml`,
  `go.mod`, `pom.xml`, `platformio.ini`, `Dockerfile`, `.github/workflows/*`.
- Docs and info files: `README.md`, `CONTRIBUTING.md`, `ARCHITECTURE.md`,
  any existing `CLAUDE.md`/`AGENTS.md`, `docs/**/*.md`, and `.env.example`.
  These often state the stack, deploy target, data stores, conventions, and
  non-goals in plain language — read them before asking so the questions can
  reference and confirm specifics ("I see you deploy to X per the README —
  still accurate?") instead of asking generically.

Present findings as defaults to confirm; skip a question entirely when a doc
already gives a clear, unambiguous answer.

Group the questions; batch them:

1. **Domain(s)** — Which apply: `web_app`, `backend_heavy`, `embedded`,
   `cross_cutting`-only? (drives which agents are disabled)
2. **Language & stack** — Primary language(s), framework(s), and versions.
3. **Runtime / deploy target** — e.g. Vercel, AWS ECS, k8s, bare metal, MCU
   family/RTOS.
4. **Data stores** — DBs, caches, queues, warehouses (or "none").
5. **Team & review norms** — Solo or team? PR reviews required? Trunk-based?
6. **Testing maturity** — What exists today (unit/integration/e2e/none) and the
   bar for "done".
7. **CI/CD** — System in use (GitHub Actions, GitLab CI, none) and deploy cadence.
8. **Performance / reliability budgets** — Latency/throughput/uptime targets, or
   "best effort".
9. **Security & compliance** — Handles PII/payments/health data? Auth model?
   Regulatory constraints (SOC2, HIPAA, safety certs)?
10. **Conventions & non-goals** — Style guide, forbidden patterns, and things
    the project explicitly will NOT do.

## Tailoring Rules

All tailoring goes in `.agentsmith/overrides.json`. Never edit or delete files in
`agents/` or `skills/` for one project: those are shared with upstream, and local
edits turn every later sync into a manual merge. The generator applies the overrides.

```json
{
  "context": ["- Stack: Python 3.12, FastAPI", "- Runtime: k8s"],
  "disabled": ["firmware-engineer", "ux-ui-designer"],
  "agents": {
    "database-engineer": {
      "context": "Migrations via Alembic only.",
      "model": "sonnet"
    }
  }
}
```

Every key is optional. `tools` and `skills` replace the canonical list, so include
everything the agent still needs. `"model": null` inherits the session model.

### Disabling (which agents to switch off)

- Keep every agent whose `domain` is in the confirmed domain set.
- **Always keep** `cross_cutting`, `orchestrator`, and `project-intake`.
- Drop `ux-ui-designer` and `frontend-engineer` if there is no UI.
- Drop `data-engineer` / `database-engineer` if "none" for data stores.
- Drop `security-architect` only if the user explicitly declines it; otherwise
  keep it whenever auth/PII/payments/exposure exist.
- Disabling an agent means listing it in `disabled`; remove the entry to bring it back.

### Per-agent tuning (`agents.<name>`)

- `model`: use a lighter model (`sonnet`/`haiku`) for reviewers, PMs, designers,
  and QA; leave engineers/architects to inherit the strong default.
- `tools`: narrow to what the stack needs — drop `Bash` from pure-review agents;
  add nothing an agent doesn't use. Least privilege wins.
- `context`: rules that matter to this role only.
- `skills`: remove skill references the project doesn't use (e.g. drop
  `performance-tuning` if budgets are "best effort").

### Project-context injection

Put the shared facts in the top-level `context`. The generator renders it at the top
of every enabled agent, followed by that agent's own `context`:

```markdown
## Project Context

- Stack: <language/framework/versions>
- Runtime: <deploy target>
- Data: <stores or "none">
- Conventions: <style, required checks>
- Constraints: <perf/security/compliance>
- Non-goals: <explicitly out of scope>
```

Write only the bullets, not the heading. Keep it ≤ 12 lines.

## The Profile Artifact

Write both:

- `.agentsmith/profile.md` — the block above plus the full Q&A, human-readable.
- `.agentsmith/profile.json` — every answer as structured fields, so a future
  `project-intake` run loads them as defaults.

## Output Expectations

- A confirmed profile written to `.agentsmith/`.
- An `.agentsmith/overrides.json` that passes the validator, and regenerated output.
- A concrete diff summary: which agents were disabled, which were tuned and how.
- Idempotent: running twice with the same answers produces no further changes.
