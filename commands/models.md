---
description: Choose which AI models the dev team runs on (Claude, local open-source models through Ollama, or any provider through a gateway), or show the current choice
argument-hint: "status | claude | ollama [deep=… mid=… fast=…] | gateway <url> deep=… mid=… fast=… | custom <url> deep=… mid=… fast=…"
---

Set up the dev team's models for this project: `$ARGUMENTS`

## How the team picks models
Each agent asks for a **tier**, not a model, so the agent files never change:

| Tier | Claude Code alias | Agents |
| --- | --- | --- |
| deep | `opus` | Product Manager, Software Engineer, Code Reviewer |
| mid | `sonnet` | Research Analyst, UX Designer, QA Engineer, Product Marketing Manager |
| fast | `haiku` | Technical Writer, background helpers |

The main conversation (the Engineering Manager) and the Goldfish reviewers
use the session's model. A profile maps the three tiers to real models with
these environment variables, written to the project's
`.claude/settings.local.json` under `"env"`:

- `ANTHROPIC_BASE_URL`: where requests go (left out for Claude).
- `ANTHROPIC_AUTH_TOKEN`: only ever the literal `ollama` for Ollama. **Never
  write a real key or token into a file.** For a gateway, the person sets
  `ANTHROPIC_AUTH_TOKEN` in their own environment.
- `ANTHROPIC_DEFAULT_OPUS_MODEL`, `ANTHROPIC_DEFAULT_SONNET_MODEL`,
  `ANTHROPIC_DEFAULT_HAIKU_MODEL`: the deep, mid and fast models.
- `ANTHROPIC_MODEL`: the main conversation's model (the deep model).
- `CLAUDE_CODE_SUBAGENT_MODEL`: helpers with no tier of their own (the mid
  model), so no request quietly goes to another provider.

## Profiles

| Profile | What it is | Base URL | Defaults |
| --- | --- | --- | --- |
| `claude` | Anthropic's Claude (the default) | none | removes every key above |
| `ollama` | Open-source models on this computer, through Ollama 0.14 or later | `http://localhost:11434` (no `/v1`) | all tiers `qwen3-coder` unless given |
| `gateway` | Any provider (OpenAI, Gemini, Mistral, DeepSeek, vLLM, OpenRouter, Ollama…) through a LiteLLM proxy or another Anthropic-compatible gateway | given, default `http://localhost:4000` | tier names required, e.g. `deep=team-deep` |
| `custom` | Any other server that speaks the Anthropic Messages API | given | tier names required |

For `gateway`, the example LiteLLM config in this plugin
(`models/litellm-config.example.yaml`) defines `team-deep`, `team-mid` and
`team-fast`, so `/dev-team:models gateway deep=team-deep mid=team-mid fast=team-fast`
works once the person fills in their providers.

## What to do
1. **`status`, or no argument:** read `.claude/settings.local.json` in the
   project root and say which profile is active and which model each tier
   uses. Change nothing.
2. **Any profile:**
   - Read `.claude/settings.local.json` (create it as `{}` if missing) and keep
     every other setting exactly as it is.
   - Set or remove only the keys listed above, as the profile says. Never
     write a secret.
   - For `ollama`, check `ollama --version` if the command exists, and list
     the installed models (`ollama list`). Warn if a named model is not
     installed (the person pulls it with `ollama pull <model>`).
   - For `gateway` and `custom`, if `ANTHROPIC_AUTH_TOKEN` is not set in the
     environment, tell the person to set it themselves (for example in
     PowerShell: `[Environment]::SetEnvironmentVariable("ANTHROPIC_AUTH_TOKEN", "<key>", "User")`).
3. Show the person the resulting `env` block, and tell them the change takes
   effect in a **new session** in this project (or after restarting the app).

## Advice to give with a non-Claude profile
- Use models with strong tool calling for the deep tier (coding models
  such as Qwen3-Coder). Small models often fail at multi-step tool use.
- Local models are free per token but slower; a gateway lets you mix, e.g. a
  hosted model for deep and a local one for fast.
- Prompt caching and some Claude features (adaptive thinking, server tools)
  may not exist on other providers, so runs can cost more tokens there.
- `/dev-team:models claude` switches back at any time.
