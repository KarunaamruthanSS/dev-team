# Dev Team

A software team of AI agents for Claude Code, with a live dashboard that shows
who is working and what they are doing right now.

## The team

| Step | Designation | What they do |
| --- | --- | --- |
| – | 🧭 Engineering Manager | The main conversation. Runs the pipeline, briefs each agent, asks you for approval. |
| 1 | 🔎 Research Analyst | Researches users, competitors and technology with Perplexity, with cited sources. |
| 2 | 📋 Product Manager | Writes the spec with testable acceptance criteria. |
| 3 | 🐟 Goldfish Review Board | Fresh-eyes reviewers from the Elephant-Goldfish (EGM) plugin: Zoom-out, Fresh-eyes Reader, Design Critic, Build-readiness. |
| 4 | 🎨 UX Designer | Designs screens, flows, wording and accessibility. |
| 5 | 💻 Software Engineer | Writes the code, test-first. |
| 6 | 🧪 QA Engineer | Tests every acceptance criterion, end to end. |
| 7 | 🛡️ Code Reviewer + 🔭 Zoom-out | Bugs, security, complexity, and "is this the simplest change?". |
| 8 | 📝 Technical Writer | README, guides, changelog. |
| 9 | 📣 Product Marketing Manager | Explains the result in plain, customer-facing language. |

You approve twice: after the spec is reviewed, and at the end. Nothing is
committed, pushed or published without your yes.

## Use it

- `/dev-team:build-feature <your idea>` starts the pipeline (standard size).
- `/dev-team:build-feature --lite <small change>`: skips research, UX and
  marketing, and uses one Goldfish reviewer. Cheapest.
- `/dev-team:build-feature --full <big feature>`: all four Goldfish reviewers
  and deeper research.
- `/dev-team:fix-bug <the bug>` fixes a bug in an existing codebase (see below).
- `/dev-team` opens the dashboard.
- `/dev-team:models` shows or changes which AI models the team runs on.

## Fixing a bug in an existing codebase

Open a session in the project's folder and describe the bug: what happens,
steps to reproduce, expected vs actual, error output.

```
/dev-team:fix-bug The cart total is wrong when a discount code is applied twice. Steps: add item, apply SAVE10 twice. Expected $90, got $81.
```

1. **Reproduce** (QA Engineer): runs the project and the steps, and writes a
   test that fails because of the bug. Not reproduced? It stops and asks you.
2. **Diagnose** (Software Engineer): finds the root cause at `file:line` with
   evidence, and what else is at risk. No code changes yet.
3. **Fresh-eyes check** (Goldfish Zoom-out): root cause or only the symptom?
   Then **you approve** the fix plan.
4. **Fix test-first** (Software Engineer): the failing test passes, and the
   whole existing suite still passes.
5. **Verify** (QA Engineer) and 6. **review** (Code Reviewer, from the diff
   outward through every caller).
7. **Log it** (Technical Writer): a CHANGELOG entry.

`--auto` skips the approvals (it still never commits); `--full` adds a second
Goldfish reviewer and a Zoom-out review of the fix for hard or risky bugs.
Like a human team, it needs a project it can run, and it does best on bugs it
can reproduce; for bugs seen only in production, give it logs.

## Token use

- Each agent runs on the tier its job needs: deep (Product Manager, Software
  Engineer, Code Reviewer), mid (Research, UX, QA, Marketing), fast
  (Technical Writer).
- Agents hand back at most 8 lines; the detail stays in their files, and the
  Engineering Manager opens a file only when it needs to decide something.
- Fix rounds resume the same agent instead of starting a new one, so it keeps
  its context and prompt cache.
- Research and QA have explicit budgets (searches, tests).
- The dashboard shows each agent's model and an estimate of the session cost.
- Each agent has a reasoning effort to match its job: high for the Product
  Manager, Software Engineer and Code Reviewer, medium for the others, low for
  the Technical Writer. The Research Analyst and Marketing skip loading the
  project's CLAUDE.md, which they don't need.

## Shared tool list

`team-tools.json` (at the plugin root) is the one list of tools every
dev-team agent is offered. Tools the team never uses (database, design,
chat, desktop-control and app-management connectors) are kept out of the
agents, so they don't carry those tools' descriptions in every request.

- Edit the file to add or remove a tool; `*` matches many (`mcp__*playwright*`).
- If an agent needs a tool that isn't listed, it stops with `NEEDS TOOL`, and
  the Engineering Manager asks you: add it, continue without it, or stop.
- Your own main conversation and other plugins' agents are not affected.
- `"enabled": false` offers agents every tool again. If the file is missing
  or broken, agents get every tool too, so a bad edit never stops a run.

## Code graph (graphify): fewer tokens

**Why install it:** without it, agents open whole files to find code, and
every line read costs tokens. With graphify, they ask a map ("where is
`start` defined? what calls it?"), get a few lines back and read only those.
The bigger the project, the more it saves, and building the map is free.

### How it works

1. [graphify](https://github.com/Graphify-Labs/graphify) (Apache-2.0) reads
   your source code and builds a map of it: every function and class, who
   calls whom, which file imports which, and which tests touch what.
2. The map is saved in `graphify-out/graph.json` in your project.
3. Code-facing agents (PM, engineer, QA, reviewer, writer) look things up
   through the plugin's `code-graph` skill instead of reading files.
4. **The map only says where to look.** Agents always read the real lines
   before they edit, test or judge anything, and they double-check any "not
   found" with a text search, because graphify can miss some tests and
   callers. The engineer refreshes the map after each change.

### How to install it

You need Python 3. Then run:

```bash
pip install graphifyy
```

The package name has a double **y** (`graphifyy`); the command it installs
is `graphify`. Check it works from any project folder:

```bash
graphify update .
```

If your terminal says `graphify` is not found, the install folder isn't on
your PATH. On Windows, `pip install --user` puts it in
`%APPDATA%\Python\Python3XX\Scripts\`. Add that folder to PATH, or let the
team find it there: step 0 looks in that folder and records the full path in
`docs/team/PROJECT-MAP.md`.

### How to use it

- **Nothing to do in a run.** `/dev-team:build-feature` and
  `/dev-team:fix-bug` run `graphify update .` at step 0, and the agents use
  the map by themselves. If graphify isn't installed, the team says so once
  and falls back to normal file search.
- **Look things up yourself** from the project folder:

  | You want | Command |
  | --- | --- |
  | A file's functions with line numbers | `graphify outline app.js` |
  | Where something is defined | `graphify def start` |
  | Who calls it | `graphify callers start` |
  | Tests that use it | `graphify tests start` |
  | What a change could break | `graphify affected start --depth 2` |

- **See your project's structure:** open `graphify-out/graph.html` in a
  browser.
- **Keep it free:** the team never runs `graphify extract` on docs or
  images, because that sends files to an AI model and costs tokens.
- Add `graphify-out/` to your `.gitignore`. It is rebuilt from the code at
  any time.

## Memory and context window

The team keeps its memory in files, not in the chat, so a full context window
never loses work:

| File | Holds |
| --- | --- |
| `docs/team/PROJECT-MAP.md` | Stack, commands and layout, written once; agents read it instead of exploring |
| `docs/team/LESSONS.md` | Up to 15 lessons from past runs |
| `docs/team/<feature>/STATUS.md` | The run's log: step reached, results, your decisions, open items |

- `/dev-team:resume <feature>` continues a run in a **new session** from its
  `STATUS.md`, with an empty context. Use it after a long run or a fix loop.
- When Claude Code compacts a long conversation, the dashboard mod tells the
  summary to keep the run's state and to re-read `STATUS.md` afterwards.
- The dashboard shows the feature in progress and where its log is.

## Models: Claude, open source or any provider

Agents ask for a tier, and a profile maps tiers to real models:

| Command | Runs the team on |
| --- | --- |
| `/dev-team:models claude` | Claude (default) |
| `/dev-team:models ollama deep=qwen3-coder mid=qwen3-coder fast=qwen3-coder` | open-source models on your computer (Ollama 0.14+) |
| `/dev-team:models gateway http://localhost:4000 deep=team-deep mid=team-mid fast=team-fast` | any provider through a LiteLLM proxy; see `models/litellm-config.example.yaml` |
| `/dev-team:models custom <url> deep=… mid=… fast=…` | any server that speaks the Anthropic Messages API |

The profile is written to the project's `.claude/settings.local.json` and
takes effect in a new session. Keys are never written to files: set
`ANTHROPIC_AUTH_TOKEN` in your own environment for a gateway.

Every agent writes its work to `docs/team/<feature>/` in your project
(`01-research.md` … `09-marketing-brief.md`), so you can read each hand-off.

## The dashboard

- **Pipeline bar**: how many of the 9 steps are done.
- **One card per team member**: their designation, what they do, and a status:
  `Not started`, `● Working` (with the task and the step they are on right now,
  such as "Reading spec.md" or "Running the tests"), `✓ Done`, or
  `✗ Needs attention`.
- **Watch** opens a working agent's own conversation.
- **Recent activity**: who started and finished what.

## Setup

1. **Perplexity** (research): get an API key from Perplexity, then set it as a
   Windows user environment variable named `PERPLEXITY_API_KEY` and restart the
   Claude app. Without it, the Research Analyst uses web search instead.
   The server starts with `cmd /c npx`, so Node.js must be installed. On macOS
   or Linux, change `.mcp.json` to run `npx` directly.
2. **Goldfish reviews**: the EGM plugin (`egm@egm`) must be installed.
3. **Recommended plugins**: see the next section. The team works without
   them, but some agents do a better job with them.
4. **Code graph** (recommended, saves tokens): `pip install graphifyy`.
   See [Code graph (graphify)](#code-graph-graphify-fewer-tokens).

## Recommended plugins

The agents are told to use these skills when they are installed. If one is
missing, the agent skips it and works from its own instructions, so nothing
breaks. Install them from the Anthropic Directory (the plugin catalog in the
Claude app, or `/plugin` in Claude Code).

| Plugin | Skill the team uses | Used by | Why it helps |
| --- | --- | --- | --- |
| **Superpowers** (obra) | `test-driven-development` | Software Engineer | A strict write-the-test-first routine for every change. |
| **Product Management** (Anthropic) | `write-spec` | Product Manager | A proven structure for feature specs and acceptance criteria. |

Other plugins the agents use when present: Playwright and E2E Test Generator
(QA), Context7 (Software Engineer, library docs), Security Guidance and
pr-review-toolkit (Code Reviewer), Marketing and Product Marketing (marketing
brief).

**Token note:** Superpowers adds a start-of-session hook that loads its
instructions into every session. Expect a slightly higher token cost per
session after installing it.
