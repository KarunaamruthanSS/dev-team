<!-- dev-team:start -->
# Dev Team Pipeline (Devin)

When the user asks to build a feature, fix a bug with the dev team, or resume a `docs/team/<slug>/` run:
- Activate the matching skill in `.devin/skills/`: `dev-team-build-feature`, `dev-team-fix-bug`, `dev-team-resume`, or `dev-team-models`.
- Load role instructions on demand from `.devin/roles/dev-team-<role>.md` rather than reading every role upfront.
- Store all inter-agent handoffs in `docs/team/<slug>/` (`STATUS.md`, `01-research.md` ... `09-marketing-brief.md`) plus shared `docs/team/PROJECT-MAP.md` and `docs/team/LESSONS.md`.
- Use `.devin/skills/code-graph/SKILL.md` (`graphify`) before reading whole source files whenever `graphify-out/graph.json` is present.
<!-- dev-team:end -->
