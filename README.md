# Dev Team

A token-efficient software engineering team of AI agents — from research and product spec to fresh-eyes review, test-first implementation, QA, code review, docs, and marketing — built for **Claude Code**, **Antigravity**, **OpenCode**, **Cursor**, **VS Code (GitHub Copilot)**, **Windsurf**, **Roo Code**, **Cline**, and **Devin**.

## The team

| Step | Role | What they do |
| --- | --- | --- |
| – | 🧭 Engineering Manager | Runs the pipeline, briefs each role, tracks `STATUS.md`, and pauses for your approval. |
| 1 | 🔎 Research Analyst | Researches users, competitors, and technology via Perplexity MCP (or web search) with dated citations. |
| 2 | 📋 Product Manager | Writes `02-spec.md` with clear non-goals, testable acceptance criteria, and an implementation plan. |
| 3 | 🐟 Fresh-Eyes ("Goldfish") Reviewer | Cold, context-isolated reviewers using bundled standards (`zoom-out`, `build-readiness`, `comprehension`, `design-critic`, `codebase-details`). Zero external plugin required. |
| 4 | 🎨 UX Designer | Designs user flows, screen states, copy, and WCAG 2.1 AA accessibility (`04-design.md`). |
| 5 | 💻 Software Engineer | Implements the approved spec test-first (`05-build-notes.md`). |
| 6 | 🧪 QA Engineer | Verifies every acceptance criterion end-to-end (`06-test-report.md`). |
| 7 | 🛡️ Code Reviewer + 🔭 Zoom-out | Audits correctness, security, blast radius, and simplicity (`07-code-review.md`, `07-zoom-out.md`). |
| 8 | 📝 Technical Writer | Updates README, guides, and CHANGELOG (`08-docs-summary.md`). |
| 9 | 📣 Product Marketing Manager | Translates what shipped into plain customer-facing copy and FAQ (`09-marketing-brief.md`). |

You approve twice: after the spec passes fresh-eyes review, and at wrap-up. Nothing is committed, pushed, or deployed without your explicit yes.

---

## Install in Your IDE

Requires Node.js 20+ for the CLI installer (or copy directly from [`bundles/`](./bundles) with zero dependencies).

### Quick Install via CLI

Run from inside your target project folder:

```bash
# OpenCode (.opencode/{agents,commands,skills} + merges opencode.json; no package.json needed in target project)
npx github:KarunaamruthanSS/dev-team init --ide opencode

# OpenCode (global install into ~/.config/opencode)
npx github:KarunaamruthanSS/dev-team init --ide opencode --global

# Google Antigravity (global plugin into ~/.gemini/config/plugins/dev-team)
npx github:KarunaamruthanSS/dev-team init --ide antigravity --global

# Google Antigravity (workspace-only into .agents/)
npx github:KarunaamruthanSS/dev-team init --ide antigravity

# Cursor (.cursor/{agents,commands,skills,rules,mcp.json})
npx github:KarunaamruthanSS/dev-team init --ide cursor

# VS Code / GitHub Copilot (.github/{agents,prompts,skills} + .vscode/mcp.json)
npx github:KarunaamruthanSS/dev-team init --ide vscode

# Windsurf (.windsurf/{workflows,roles,skills,rules})
npx github:KarunaamruthanSS/dev-team init --ide windsurf

# Roo Code (.roomodes + .roo/{rules-dev-team-manager,skills,mcp.json})
npx github:KarunaamruthanSS/dev-team init --ide roo

# Cline (.clinerules/{workflows,roles,skills})
npx github:KarunaamruthanSS/dev-team init --ide cline

# Devin (AGENTS.md + .devin/{roles,skills} in project root)
npx github:KarunaamruthanSS/dev-team init --ide devin

# Devin (global install into ~/.config/devin or %APPDATA%\devin)
npx github:KarunaamruthanSS/dev-team init --ide devin --global

# Multiple IDEs at once (your existing JSON entries are kept)
npx github:KarunaamruthanSS/dev-team init --ide opencode,cursor,vscode
```

> **Your files stay yours:** the installer adds its entries to existing JSON configs and its own marked section to an existing `AGENTS.md`. A config it cannot parse (comments, YAML) is left untouched; ours is written beside it, e.g. `.vscode/mcp.dev-team.json`, for you to copy from.

> **Windows legacy MCP hosts:** All generated MCP configs use cross-platform `npx` by default. If an older Windows client fails to spawn `npx` directly, add `--os windows-cmd` to emit `cmd /c npx`.

### Claude Code (Native Plugin + Live Dashboard)

This repository's root is also a native Claude Code plugin (including the live JSX side-pane dashboard and `team-tools.json` filter):

- **Recommended:** load it as a plugin, for the dashboard, the shared tool list, and the `/dev-team:…` commands.
- Or copy plain files into a project's `.claude/` folder. The agents and commands are then named `dev-team-…` (for example `/dev-team-build-feature`), without the dashboard or the shared tool list:
  ```bash
  npx github:KarunaamruthanSS/dev-team init --ide claude
  ```

### Zero-CLI Manual Copy

Pre-built bundles for every IDE live under [`bundles/`](./bundles):

| IDE | Pre-built Folder | Target Location |
| --- | --- | --- |
| **Antigravity** | `bundles/antigravity/` | `~/.gemini/config/plugins/dev-team/` |
| **OpenCode** | `bundles/opencode/` | Project root (`.opencode/` + `opencode.json`) or `~/.config/opencode/` |
| **Cursor** | `bundles/cursor/.cursor/` | Project `.cursor/` |
| **VS Code Copilot** | `bundles/vscode-copilot/` | Project `.github/` + `.vscode/mcp.json` |
| **Windsurf** | `bundles/windsurf/.windsurf/` | Project `.windsurf/` |
| **Roo Code** | `bundles/roo-code/` | Project `.roomodes` + `.roo/` |
| **Cline** | `bundles/cline/.clinerules/` | Project `.clinerules/` |
| **Devin** | `bundles/devin/` | Project root (`AGENTS.md` + `.devin/`) or `~/.config/devin/` |

---

## Commands & Workflows

| Workflow | Claude Code | OpenCode / Cursor / Copilot / Windsurf | Cline | Antigravity / Devin Skill | Roo Code Mode |
| --- | --- | --- | --- | --- | --- |
| **Build a feature** | `/dev-team:build-feature [--lite\|--pro-lite\|--full] <idea>` | `/dev-team-build-feature [--lite\|--pro-lite\|--full] <idea>` | `/dev-team-build-feature.md <idea>` | `dev-team-build-feature` | `🧭 Dev Team Manager` |
| **Fix a bug** | `/dev-team:fix-bug [--full] [--auto] <bug>` | `/dev-team-fix-bug [--full] [--auto] <bug>` | `/dev-team-fix-bug.md <bug>` | `dev-team-fix-bug` | `🧭 Dev Team Manager` |
| **Resume a run** | `/dev-team:resume [slug]` | `/dev-team-resume [slug]` | `/dev-team-resume.md [slug]` | `dev-team-resume` | `🧭 Dev Team Manager` |
| **Configure models** | `/dev-team:models ...` | `/dev-team-models ...` | `/dev-team-models.md ...` | `dev-team-models` | Per-mode API profile |
| **Live dashboard** | `/dev-team` | `docs/team/<slug>/STATUS.md` | `docs/team/<slug>/STATUS.md` | `docs/team/<slug>/STATUS.md` | `STATUS.md` |

- `--lite`: small change — skips research, UX, and marketing, and runs 1 fresh-eyes lens (`zoom-out`).
- `--pro-lite`: a real feature on a tighter token budget — research, spec, UX, build, and docs work as in `standard`, but with 1 fresh-eyes lens on the spec (`build-readiness`), one QA pass with no re-test, a `zoom-out` review instead of the Code Reviewer, and no marketing brief. Nobody does a dedicated bug and security review in this mode, so use `standard` for logins, payments, or personal data.
- *(default)* `standard`: balanced research, 2 fresh-eyes lenses (`zoom-out` + `build-readiness`), conditional UX, code review + post-build zoom-out, and concise marketing brief.
- `--full`: thorough research, all 4 fresh-eyes lenses (`zoom-out`, `build-readiness`, `comprehension`, `design-critic`) with individual raw reports saved under `03-goldfish/`.

### Example Run (e.g. OpenCode / Cursor / Copilot / Windsurf)

```text
# Build a new feature
/dev-team-build-feature Add a Pomodoro focus timer with 25m focus, 5m break, and keyboard shortcuts

# Fix a bug test-first in an existing repo
/dev-team-fix-bug Cart total is wrong when SAVE10 is applied twice. Steps: add $100 item, apply SAVE10 twice. Expected $90, got $81.

# Continue a long run in a fresh chat session
/dev-team-resume pomodoro-timer
```
*(In Claude Code plugin mode, replace `/dev-team-` with `/dev-team:`; in Antigravity, say `Use dev-team-build-feature to build: ...`.)*

---

## How Memory & `docs/team/` Work

**Note:** `docs/team/` does **not** belong inside this plugin repository — it is created automatically at **runtime inside the project you are building** when you start a run:

| Path (in your target project) | Purpose |
| --- | --- |
| `docs/team/PROJECT-MAP.md` | Stack, run/test commands, folder layout, and `graphify` path (under 60 lines). Created once at Step 0 and reused across runs so agents don't waste tokens re-exploring. |
| `docs/team/LESSONS.md` | Up to 15 short lessons from past runs in that codebase. |
| `docs/team/<slug>/STATUS.md` | Run checkpoint log: mode, step reached, verdicts, and your decisions. Powers `resume` in a brand-new chat session with an empty context window. |
| `docs/team/<slug>/01-research.md` … `09-marketing-brief.md` | Structured file handoffs between roles (agents return ≤ 8 lines in chat and leave detail in files). |

In your target projects, always add `graphify-out/` to `.gitignore`. You can either commit `docs/team/` as living design history or ignore `docs/team/<slug>/` while keeping `PROJECT-MAP.md` and `LESSONS.md`.

---

## Optional Setup for Maximum Quality & Token Savings

1. **Code Graph (`graphify`) — Huge Token Savings (Free, Local AST)**:
   ```bash
   pip install graphifyy
   graphify update .
   ```
   *(Note the double `y` in the PyPI package name `graphifyy`; the CLI command is `graphify`.)*
   Agents query `graphify outline`, `def`, `callers`, `tests`, and `affected` through the bundled `code-graph` skill instead of opening entire files, then verify exact lines in source.
2. **Perplexity MCP (Live Cited Research)**:
   Set `PERPLEXITY_API_KEY` in your OS environment (in OpenCode's `opencode.json`, `mcp.perplexity.enabled` defaults to `false` when `PERPLEXITY_API_KEY` is unset so non-Node projects run immediately without spawning `npx`; set `"enabled": true` once your key and Node.js are available). When unset, the Research Analyst automatically falls back to built-in web search.
3. **Claude Code Shared Tool List (`team-tools.json`)**:
   In Claude Code, `hooks/register.tsx` filters tools offered to `dev-team:*` subagents down to `team-tools.json` (~35% / ~28k fewer input tokens per subagent spawn). Set `"enabled": false` to offer all connected tools.

---

## Repository Architecture (Contributors)

Canonical prompts and skills live in [`core/`](./core) so edits stay in sync across every IDE:

```text
core/
├── agents/      # 9 role definitions with tier & access metadata
├── workflows/   # build-feature, fix-bug, resume, models templates
└── skills/      # code-graph, perplexity-research, fresh-eyes-review (+ standards)
```

After editing anything in `core/`, rebuild all IDE targets and run the validation suite:

```bash
npm run build
npm test
```
