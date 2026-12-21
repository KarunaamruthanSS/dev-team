---
trigger: model_decision
description: Apply when running /dev-team-build-feature, /dev-team-fix-bug, or /dev-team-resume workflows.
---

# Dev Team Rules for Windsurf

- Load role instructions on demand from `.windsurf/roles/dev-team-<role>.md` rather than reading every role upfront.
- Keep all step outputs and `STATUS.md` updated in `docs/team/<slug>/`.
- Use `.windsurf/skills/code-graph/SKILL.md` (`graphify`) before opening full source files.
