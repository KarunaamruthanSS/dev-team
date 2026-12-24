import fs from 'node:fs'
import path from 'node:path'

export const SUPPORTED_IDES = [
  'claude',
  'antigravity',
  'opencode',
  'cursor',
  'vscode',
  'windsurf',
  'roo',
  'cline',
  'devin',
]

const AGENT_ORDER = [
  'research-analyst',
  'product-manager',
  'fresh-eyes-reviewer',
  'ux-designer',
  'software-engineer',
  'qa-engineer',
  'code-reviewer',
  'technical-writer',
  'product-marketing-manager',
]

const WORKFLOW_ORDER = ['build-feature', 'fix-bug', 'resume', 'models']

/** Parse simple flat YAML frontmatter (`key: value`) + markdown body. */
export function parseMarkdownWithFrontmatter(raw) {
  const normalized = raw.replace(/\r\n/g, '\n')
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(normalized)
  if (!match) return { meta: {}, body: normalized.trimStart() }

  const meta = {}
  for (const line of match[1].split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const idx = trimmed.indexOf(':')
    if (idx < 0) continue
    const key = trimmed.slice(0, idx).trim()
    let val = trimmed.slice(idx + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    } else if (val === 'true') {
      val = true
    } else if (val === 'false') {
      val = false
    }
    meta[key] = val
  }

  return { meta, body: match[2].trimStart() }
}

/** Escape YAML scalar string when needed. */
export function yamlScalar(value) {
  if (typeof value === 'boolean' || typeof value === 'number') return String(value)
  const str = String(value ?? '')
  if (/[:#\[\]{}&*!|>'"%@`]/.test(str) || str.startsWith('-') || str.includes('\n')) {
    return JSON.stringify(str)
  }
  return str
}

/** Load canonical `core/` definitions from the plugin root. */
export function loadCore(pluginRoot) {
  const coreDir = path.join(pluginRoot, 'core')

  const agents = AGENT_ORDER.map(slug => {
    const filePath = path.join(coreDir, 'agents', `${slug}.md`)
    const { meta, body } = parseMarkdownWithFrontmatter(fs.readFileSync(filePath, 'utf8'))
    return { slug, meta, body }
  })

  const workflows = WORKFLOW_ORDER.map(slug => {
    const filePath = path.join(coreDir, 'workflows', `${slug}.md`)
    const { meta, body } = parseMarkdownWithFrontmatter(fs.readFileSync(filePath, 'utf8'))
    return { slug, meta, body }
  })

  const skillsDir = path.join(coreDir, 'skills')
  const skills = []
  for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const files = readTreeRelative(path.join(skillsDir, entry.name))
    skills.push({ name: entry.name, files })
  }
  skills.sort((a, b) => a.name.localeCompare(b.name))

  return { agents, workflows, skills }
}

function readTreeRelative(rootDir, prefix = '') {
  const results = []
  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name
    const full = path.join(rootDir, entry.name)
    if (entry.isDirectory()) {
      results.push(...readTreeRelative(full, rel))
    } else {
      results.push({ relPath: rel, content: fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n') })
    }
  }
  return results
}

function renderWorkflowBody(body, vars) {
  return body
    .replaceAll('{{ARGUMENTS_LINE}}', vars.argumentsLine)
    .replaceAll('{{AGENT_PREFIX}}', vars.agentPrefix)
    .replaceAll('{{DELEGATION_NOTE}}', vars.delegationNote)
    .replaceAll('{{RESUME_CMD}}', vars.resumeCmd)
    .replaceAll('{{STANDARDS_DIR}}', vars.standardsDir)
}

function copySkillsInto(filesMap, skills, baseDir) {
  for (const skill of skills) {
    for (const file of skill.files) {
      filesMap.set(`${baseDir}/${skill.name}/${file.relPath}`, file.content)
    }
  }
}

function mcpCommandParts(osMode = 'posix') {
  if (osMode === 'windows-cmd') {
    return { command: 'cmd', args: ['/c', 'npx', '-y', '@perplexity-ai/mcp-server'] }
  }
  return { command: 'npx', args: ['-y', '@perplexity-ai/mcp-server'] }
}

// ---------------------------------------------------------------------------
// 1. Claude Code Adapter
// ---------------------------------------------------------------------------
const CLAUDE_TIER_MODEL = { deep: 'opus', mid: 'sonnet', fast: 'haiku' }

/**
 * The plugin (default) or, with scope "workspace", plain files under a
 * project's .claude/. Only the plugin gets the `dev-team:` namespace, the
 * dashboard and the shared tool list, so workspace files carry the prefix in
 * their own names and mention neither.
 */
export function buildClaudeFiles(core, options = {}) {
  const files = new Map()
  const isWorkspace = options.scope === 'workspace'
  const base = isWorkspace ? '.claude/' : ''
  const own = slug => (isWorkspace ? `dev-team-${slug}` : slug)
  const mcp = mcpCommandParts(options.osMode)

  files.set(
    '.mcp.json',
    JSON.stringify(
      {
        mcpServers: {
          perplexity: {
            command: mcp.command,
            args: mcp.args,
            env: { PERPLEXITY_API_KEY: '${PERPLEXITY_API_KEY}' },
          },
        },
      },
      null,
      2,
    ) + '\n',
  )

  for (const agent of core.agents) {
    const fm = [
      '---',
      `name: ${own(agent.meta.name)}`,
      `description: ${yamlScalar(agent.meta.description)}`,
    ]
    if (agent.meta.access === 'readonly') {
      fm.push('tools: Read, Grep, Glob, Bash, Skill')
    } else if (agent.meta.access === 'review') {
      fm.push('tools: Read, Grep, Glob, Bash, Skill, Write')
    }
    fm.push(`model: ${CLAUDE_TIER_MODEL[agent.meta.tier] ?? 'sonnet'}`)
    fm.push(`effort: ${agent.meta.effort ?? 'medium'}`)
    if (agent.meta.omitProjectContext === true) fm.push('omitClaudeMd: true')
    if (agent.meta.color) fm.push(`color: ${agent.meta.color}`)
    fm.push('---', '')

    files.set(`${base}agents/${own(agent.slug)}.md`, fm.join('\n') + agent.body)
  }

  const delegationNote = isWorkspace ? '- **Delegate. Do not do the team\'s work yourself.** Start each role with the `Agent` tool (`dev-team-<role>`) and a short 3–6 word `description`. Use `SendMessage` to resume an agent on fix rounds, and `AskUserQuestion` at approval gates.' : [
    '- **Delegate. Do not do the team\'s work yourself.** Start each role with the `Agent` tool (`dev-team:<role>`) and a short 3–6 word `description` (shown on the `/dev-team` dashboard). Use `SendMessage` to resume an agent on fix rounds, and `AskUserQuestion` at approval gates.',
    '- **Shared tool list.** Agents receive the tools in `team-tools.json` at the plugin root (`${CLAUDE_PLUGIN_ROOT}/team-tools.json`). If an agent reports `NEEDS TOOL: <tool> — <why>`, ask the person whether to add it to `team-tools.json`, continue without it, or stop.',
  ].join('\n')

  for (const wf of core.workflows) {
    const fm = [
      '---',
      `description: ${yamlScalar(wf.meta.description)}`,
      `argument-hint: ${yamlScalar(wf.meta['argument-hint'])}`,
      '---',
      '',
    ]
    const rendered = renderWorkflowBody(wf.body, {
      argumentsLine: '> $ARGUMENTS',
      agentPrefix: isWorkspace ? 'dev-team-' : 'dev-team:',
      delegationNote,
      resumeCmd: isWorkspace ? '/dev-team-resume' : '/dev-team:resume',
      standardsDir: `${base}skills/fresh-eyes-review/references`,
    })
    files.set(`${base}commands/${own(wf.slug)}.md`, fm.join('\n') + rendered)
  }

  copySkillsInto(files, core.skills, `${base}skills`)
  return files
}

// ---------------------------------------------------------------------------
// 2. Antigravity Adapter (Plugin bundle + Workspace .agents installer)
// ---------------------------------------------------------------------------
function antigravityTools(access) {
  switch (access) {
    case 'readonly':
      return '[read_file, run_command]'
    case 'review':
      return '[read_file, write_file, run_command]'
    case 'report-web':
      return '[read_file, write_file, run_command, search_web]'
    case 'report-code':
      return '[read_file, edit_file, write_file, run_command, search_web]'
    default:
      return '[read_file, edit_file, write_file, run_command, manage_task, search_web]'
  }
}

export function buildAntigravityFiles(core, options = {}) {
  const files = new Map()
  const mcp = mcpCommandParts(options.osMode)
  const isWorkspace = options.scope === 'workspace'

  if (!isWorkspace) {
    files.set(
      'plugin.json',
      JSON.stringify(
        {
          name: 'dev-team',
          displayName: 'Dev Team',
          version: '1.1.0',
          description:
            'A token-efficient software team of AI agents (research, PM, fresh-eyes review, UX, engineering, QA, code review, docs, marketing) using file-based handoffs and graphify code lookups.',
          repository: 'https://github.com/KarunaamruthanSS/dev-team',
          suggestedPrompts: [
            'Use dev-team-build-feature to design, test-first build, and review a new feature',
            'Use dev-team-fix-bug to reproduce, diagnose, and fix a bug test-first',
            'Use dev-team-resume to continue an in-progress feature from docs/team/<slug>/STATUS.md',
          ],
        },
        null,
        2,
      ) + '\n',
    )

    // Antigravity stdio MCP servers inherit OS env variables automatically when omitted.
    files.set(
      'mcp_config.json',
      JSON.stringify(
        {
          mcpServers: {
            'dev-team-perplexity': {
              command: mcp.command,
              args: mcp.args,
            },
          },
        },
        null,
        2,
      ) + '\n',
    )
  }

  const basePrefix = isWorkspace ? '.agents/' : ''

  for (const agent of core.agents) {
    const agentName = `dev-team-${agent.slug}`
    const fm = [
      '---',
      `name: ${agentName}`,
      `description: ${yamlScalar(agent.meta.description)}`,
      'subagent: true',
      'mainAgent: false',
      `tools: ${antigravityTools(agent.meta.access)}`,
      '---',
      '',
    ]
    files.set(`${basePrefix}agents/${agentName}.md`, fm.join('\n') + agent.body)
  }

  const delegationNote =
    '- **Delegate to subagents.** Launch each role via `invoke_subagent` (`TypeName: "dev-team-<role>"`) with a clear `Role` title and file-based `Prompt`. On fix rounds, resume the existing subagent via `send_message` using its `conversationId`. Use `ask_question` (or plain chat) at approval gates.'

  for (const wf of core.workflows) {
    const skillName = `dev-team-${wf.slug}`
    const fm = [
      '---',
      `name: ${skillName}`,
      `description: ${yamlScalar(wf.meta.description)}`,
      '---',
      '',
    ]
    const rendered = renderWorkflowBody(wf.body, {
      argumentsLine: 'Apply this workflow to the feature, bug, or arguments requested by the user.',
      agentPrefix: 'dev-team-',
      delegationNote,
      resumeCmd: 'dev-team-resume',
      standardsDir: `${basePrefix}skills/fresh-eyes-review/references`,
    })
    files.set(`${basePrefix}skills/${skillName}/SKILL.md`, fm.join('\n') + rendered)
  }

  copySkillsInto(files, core.skills, `${basePrefix}skills`)

  const ruleBody = [
    '# Dev Team Pipeline Conventions',
    '',
    'When the user asks to build a feature, fix a bug with the dev team, or resume a `docs/team/<slug>/` run:',
    '- Activate `dev-team-build-feature`, `dev-team-fix-bug`, or `dev-team-resume`.',
    '- Store all inter-agent handoffs in `docs/team/<slug>/` (`STATUS.md`, `01-research.md` … `09-marketing-brief.md`) plus shared `docs/team/PROJECT-MAP.md` and `docs/team/LESSONS.md`.',
    '- Use the `code-graph` skill (`graphify`) before reading whole source files whenever `graphify-out/graph.json` is present.',
    '',
  ].join('\n')

  if (isWorkspace) {
    files.set(
      '.agents/rules/dev-team.md',
      `---\ntrigger: model_decision\ndescription: Activate when running Dev Team multi-agent feature, bug-fix, or resume pipelines.\n---\n\n${ruleBody}`,
    )
  } else {
    // Plugin rules/AGENTS.md in Antigravity are plain markdown with no frontmatter.
    files.set('rules/AGENTS.md', ruleBody)
  }

  return files
}

// ---------------------------------------------------------------------------
// 3. OpenCode Adapter (.opencode/ + opencode.json)
// ---------------------------------------------------------------------------
export function buildOpenCodeFiles(core, options = {}) {
  const files = new Map()
  const mcp = mcpCommandParts(options.osMode)
  const isGlobal = options.scope === 'global'
  const prefix = isGlobal ? '' : '.opencode/'

  const enableMcp = options.enableMcp ?? Boolean(process.env.PERPLEXITY_API_KEY)

  files.set(
    'opencode.json',
    JSON.stringify(
      {
        $schema: 'https://opencode.ai/config.json',
        mcp: {
          perplexity: {
            type: 'local',
            command: [mcp.command, ...mcp.args],
            enabled: enableMcp,
            environment: {
              PERPLEXITY_API_KEY: '{env:PERPLEXITY_API_KEY}',
            },
          },
        },
      },
      null,
      2,
    ) + '\n',
  )

  for (const agent of core.agents) {
    const agentName = `dev-team-${agent.slug}`
    const fm = [
      '---',
      `name: ${agentName}`,
      `description: ${yamlScalar(agent.meta.description)}`,
      'mode: subagent',
    ]
    if (agent.meta.access === 'readonly') {
      fm.push('permission:', '  edit: deny')
    }
    fm.push('---', '')
    files.set(`${prefix}agents/${agentName}.md`, fm.join('\n') + agent.body)
  }

  const delegationNote =
    '- **Delegate to subagents.** Invoke each role via the `dev-team-<role>` subagent (defined in `.opencode/agents/dev-team-<role>.md`) so heavy file reads and test runs stay out of the main context window. Pause and ask the user in chat at every approval gate.'

  for (const wf of core.workflows) {
    const cmdName = `dev-team-${wf.slug}`
    const fm = [
      '---',
      `description: ${yamlScalar(wf.meta.description)}`,
      '---',
      '',
    ]
    const rendered = renderWorkflowBody(wf.body, {
      argumentsLine: '> $ARGUMENTS',
      agentPrefix: 'dev-team-',
      delegationNote,
      resumeCmd: '/dev-team-resume',
      standardsDir: `${prefix}skills/fresh-eyes-review/references`,
    })
    files.set(`${prefix}commands/${cmdName}.md`, fm.join('\n') + rendered)
  }

  copySkillsInto(files, core.skills, `${prefix}skills`)
  return files
}

// ---------------------------------------------------------------------------
// 4. Cursor Adapter (.cursor/)
// ---------------------------------------------------------------------------
export function buildCursorFiles(core, options = {}) {
  const files = new Map()
  const mcp = mcpCommandParts(options.osMode)

  files.set(
    '.cursor/mcp.json',
    JSON.stringify(
      {
        mcpServers: {
          perplexity: {
            command: mcp.command,
            args: mcp.args,
            env: { PERPLEXITY_API_KEY: '${env:PERPLEXITY_API_KEY}' },
          },
        },
      },
      null,
      2,
    ) + '\n',
  )

  for (const agent of core.agents) {
    const agentName = `dev-team-${agent.slug}`
    const fm = [
      '---',
      `name: ${agentName}`,
      `description: ${yamlScalar(agent.meta.description)}`,
    ]
    if (agent.meta.access === 'readonly') fm.push('readonly: true')
    fm.push('---', '')
    files.set(`.cursor/agents/${agentName}.md`, fm.join('\n') + agent.body)
  }

  const delegationNote =
    '- **Delegate to subagents.** Run each pipeline step through its `.cursor/agents/dev-team-<role>.md` subagent (or sequentially if subagents are disabled in your Cursor settings) and keep detailed artifacts inside `docs/team/<slug>/`. Stop and wait for the user at each approval gate.'

  for (const wf of core.workflows) {
    const cmdName = `dev-team-${wf.slug}`
    const fm = [
      '---',
      `description: ${yamlScalar(wf.meta.description)}`,
      '---',
      '',
    ]
    const rendered = renderWorkflowBody(wf.body, {
      argumentsLine: '> $ARGUMENTS',
      agentPrefix: 'dev-team-',
      delegationNote,
      resumeCmd: '/dev-team-resume',
      standardsDir: '.cursor/skills/fresh-eyes-review/references',
    })
    files.set(`.cursor/commands/${cmdName}.md`, fm.join('\n') + rendered)
  }

  copySkillsInto(files, core.skills, '.cursor/skills')

  files.set(
    '.cursor/rules/dev-team.mdc',
    [
      '---',
      'description: Dev Team multi-agent pipeline rules (activate for /dev-team-build-feature, /dev-team-fix-bug, /dev-team-resume)',
      'alwaysApply: false',
      '---',
      '',
      '# Dev Team Workflow',
      '',
      '- Use `/dev-team-build-feature`, `/dev-team-fix-bug`, and `/dev-team-resume` commands in `.cursor/commands/`.',
      '- Delegate role work to `.cursor/agents/dev-team-*.md` subagents and persist state in `docs/team/<slug>/STATUS.md`.',
      '- Prefer `.cursor/skills/code-graph/SKILL.md` (`graphify`) over reading full files when `graphify-out/graph.json` exists.',
      '',
    ].join('\n'),
  )

  return files
}

// ---------------------------------------------------------------------------
// 5. VS Code / GitHub Copilot Adapter (.github/ + .vscode/mcp.json)
// ---------------------------------------------------------------------------
function copilotTools(access) {
  switch (access) {
    case 'readonly':
      return '["read", "search", "shell"]'
    case 'review':
      return '["read", "search", "edit", "shell"]'
    case 'report-web':
      return '["read", "search", "edit", "web", "mcp"]'
    case 'report-code':
      return '["read", "search", "edit", "shell"]'
    default:
      return '["read", "search", "edit", "shell", "web", "mcp"]'
  }
}

export function buildVSCodeCopilotFiles(core, options = {}) {
  const files = new Map()
  const mcp = mcpCommandParts(options.osMode)

  files.set(
    '.vscode/mcp.json',
    JSON.stringify(
      {
        servers: {
          perplexity: {
            type: 'stdio',
            command: mcp.command,
            args: mcp.args,
            env: { PERPLEXITY_API_KEY: '${env:PERPLEXITY_API_KEY}' },
          },
        },
      },
      null,
      2,
    ) + '\n',
  )

  for (const agent of core.agents) {
    const agentName = `dev-team-${agent.slug}`
    const fm = [
      '---',
      `name: ${agentName}`,
      `description: ${yamlScalar(agent.meta.description)}`,
      `tools: ${copilotTools(agent.meta.access)}`,
      `readonly: ${agent.meta.access === 'readonly'}`,
      '---',
      '',
    ]
    files.set(`.github/agents/${agentName}.agent.md`, fm.join('\n') + agent.body)
  }

  const delegationNote =
    '- **Delegate to custom agents.** Run each step using the matching `.github/agents/dev-team-<role>.agent.md` subagent so intermediate searches and test output stay isolated. Pause and ask the user for confirmation at every approval gate.'

  for (const wf of core.workflows) {
    const cmdName = `dev-team-${wf.slug}`
    const fm = [
      '---',
      `description: ${yamlScalar(wf.meta.description)}`,
      'agent: agent',
      '---',
      '',
    ]
    const rendered = renderWorkflowBody(wf.body, {
      argumentsLine: 'Apply this pipeline to the user request.',
      agentPrefix: 'dev-team-',
      delegationNote,
      resumeCmd: '/dev-team-resume',
      standardsDir: '.github/skills/fresh-eyes-review/references',
    })
    files.set(`.github/prompts/${cmdName}.prompt.md`, fm.join('\n') + rendered)
  }

  copySkillsInto(files, core.skills, '.github/skills')
  return files
}

// ---------------------------------------------------------------------------
// 6. Windsurf Adapter (.windsurf/)
// ---------------------------------------------------------------------------
export function buildWindsurfFiles(core, options = {}) {
  const files = new Map()
  const mcp = mcpCommandParts(options.osMode)

  files.set(
    '.windsurf/mcp_config.example.json',
    JSON.stringify(
      {
        mcpServers: {
          perplexity: {
            command: mcp.command,
            args: mcp.args,
            env: { PERPLEXITY_API_KEY: '<YOUR_PERPLEXITY_API_KEY>' },
          },
        },
      },
      null,
      2,
    ) + '\n',
  )

  for (const agent of core.agents) {
    files.set(`.windsurf/roles/dev-team-${agent.slug}.md`, `# ${agent.meta.icon} ${agent.meta.title}\n\n${agent.body}`)
  }

  const delegationNote =
    '- **Sequential role execution (single-agent mode).** For each pipeline step, read only `.windsurf/roles/dev-team-<role>.md` and the step\'s input files in `docs/team/<slug>/`, execute that role strictly within its rules and length budget, write its output file and `STATUS.md`, and pause for user approval at every approval gate. Suggest `/dev-team-resume` in a new Cascade chat whenever context gets long or before a cold review.'

  for (const wf of core.workflows) {
    const cmdName = `dev-team-${wf.slug}`
    const fm = [
      '---',
      `description: ${yamlScalar(wf.meta.description)}`,
      '---',
      '',
    ]
    const rendered = renderWorkflowBody(wf.body, {
      argumentsLine: 'Apply this workflow to the user request.',
      agentPrefix: 'dev-team-',
      delegationNote,
      resumeCmd: '/dev-team-resume',
      standardsDir: '.windsurf/skills/fresh-eyes-review/references',
    })
    files.set(`.windsurf/workflows/${cmdName}.md`, fm.join('\n') + rendered)
  }

  copySkillsInto(files, core.skills, '.windsurf/skills')

  files.set(
    '.windsurf/rules/dev-team.md',
    [
      '---',
      'trigger: model_decision',
      'description: Apply when running /dev-team-build-feature, /dev-team-fix-bug, or /dev-team-resume workflows.',
      '---',
      '',
      '# Dev Team Rules for Windsurf',
      '',
      '- Load role instructions on demand from `.windsurf/roles/dev-team-<role>.md` rather than reading every role upfront.',
      '- Keep all step outputs and `STATUS.md` updated in `docs/team/<slug>/`.',
      '- Use `.windsurf/skills/code-graph/SKILL.md` (`graphify`) before opening full source files.',
      '',
    ].join('\n'),
  )

  return files
}

// ---------------------------------------------------------------------------
// 7. Roo Code Adapter (.roomodes + .roo/)
// ---------------------------------------------------------------------------
function rooGroups(access) {
  switch (access) {
    case 'readonly':
      return ['read', 'command']
    case 'review':
      return [
        'read',
        'command',
        ['edit', { fileRegex: '^docs/team/.*', description: 'Team review reports only' }],
      ]
    case 'report-web':
      return ['read', 'edit', 'browser', 'mcp']
    case 'report-code':
      return ['read', 'edit', 'command']
    default:
      return ['read', 'edit', 'command', 'browser', 'mcp']
  }
}

export function buildRooFiles(core, options = {}) {
  const files = new Map()
  const mcp = mcpCommandParts(options.osMode)

  files.set(
    '.roo/mcp.json',
    JSON.stringify(
      {
        mcpServers: {
          perplexity: {
            command: mcp.command,
            args: mcp.args,
            env: { PERPLEXITY_API_KEY: '${env:PERPLEXITY_API_KEY}' },
          },
        },
      },
      null,
      2,
    ) + '\n',
  )

  const customModes = [
    {
      slug: 'dev-team-manager',
      name: '🧭 Dev Team Manager',
      description: 'Orchestrates the 9-step Dev Team feature and bug-fix pipelines across role modes.',
      roleDefinition:
        'You are the Engineering Manager of the Dev Team. You plan runs, maintain docs/team/<slug>/STATUS.md, delegate each step to the matching dev-team-<role> mode via new_task, and ask the user for approval at the designated gates.',
      whenToUse: 'Use to run build-feature, fix-bug, or resume multi-agent Dev Team pipelines.',
      groups: ['read', 'edit', 'command'],
      customInstructions:
        'Read .roo/rules-dev-team-manager/ that contains build-feature, fix-bug, and resume pipelines. Delegate role steps with new_task and never commit without user approval.',
    },
    ...core.agents.map(agent => ({
      slug: `dev-team-${agent.slug}`,
      name: `${agent.meta.icon} ${agent.meta.title}`,
      description: String(agent.meta.description),
      roleDefinition: agent.body,
      whenToUse: String(agent.meta.description),
      groups: rooGroups(agent.meta.access),
    })),
  ]

  files.set('.roomodes', JSON.stringify({ customModes }, null, 2) + '\n')

  const delegationNote =
    '- **Delegate via Roo modes.** Use `new_task` to assign each step to its `dev-team-<role>` mode with a short file-based brief, and `ask_followup_question` at approval gates.'

  for (const wf of core.workflows) {
    const rendered = renderWorkflowBody(wf.body, {
      argumentsLine: 'Apply this workflow to the user request.',
      agentPrefix: 'dev-team-',
      delegationNote,
      resumeCmd: 'dev-team-manager (resume)',
      standardsDir: '.roo/skills/fresh-eyes-review/references',
    })
    files.set(`.roo/rules-dev-team-manager/${wf.slug}.md`, `# Workflow: ${wf.slug}\n\n${rendered}`)
  }

  copySkillsInto(files, core.skills, '.roo/skills')
  return files
}

// ---------------------------------------------------------------------------
// 8. Cline Adapter (.clinerules/)
// ---------------------------------------------------------------------------
export function buildClineFiles(core, options = {}) {
  const files = new Map()
  const mcp = mcpCommandParts(options.osMode)

  files.set(
    '.clinerules/mcp_settings.example.json',
    JSON.stringify(
      {
        mcpServers: {
          perplexity: {
            command: mcp.command,
            args: mcp.args,
            env: { PERPLEXITY_API_KEY: '<YOUR_PERPLEXITY_API_KEY>' },
          },
        },
      },
      null,
      2,
    ) + '\n',
  )

  for (const agent of core.agents) {
    files.set(`.clinerules/roles/dev-team-${agent.slug}.md`, `# ${agent.meta.icon} ${agent.meta.title}\n\n${agent.body}`)
  }

  const delegationNote =
    '- **Sequential role execution.** For each step, read `.clinerules/roles/dev-team-<role>.md`, carry out only that role\'s task, write its output file in `docs/team/<slug>/`, update `STATUS.md`, and pause for user approval at the gates. For a clean context window mid-run, tell the user to start a new Cline task and run `/dev-team-resume.md`.'

  for (const wf of core.workflows) {
    const cmdName = `dev-team-${wf.slug}`
    const rendered = renderWorkflowBody(wf.body, {
      argumentsLine: 'Apply this workflow to the user request.',
      agentPrefix: 'dev-team-',
      delegationNote,
      resumeCmd: '/dev-team-resume.md',
      standardsDir: '.clinerules/skills/fresh-eyes-review/references',
    })
    files.set(`.clinerules/workflows/${cmdName}.md`, `# ${wf.meta.description}\n\n${rendered}`)
  }

  copySkillsInto(files, core.skills, '.clinerules/skills')
  return files
}

// ---------------------------------------------------------------------------
// 9. Devin Adapter (AGENTS.md + .devin/{roles,skills}/)
// ---------------------------------------------------------------------------
export function buildDevinFiles(core, options = {}) {
  const files = new Map()
  const isGlobal = options.scope === 'global'
  const prefix = isGlobal ? '' : '.devin/'

  for (const agent of core.agents) {
    files.set(
      `${prefix}roles/dev-team-${agent.slug}.md`,
      `# ${agent.meta.icon} ${agent.meta.title}\n\n${agent.body}`,
    )
  }

  const delegationNote = [
    `- **Sequential or sub-session role execution.** For each pipeline step, read only \`${prefix}roles/dev-team-<role>.md\` and the step's input files in \`docs/team/<slug>/\`, execute that role strictly within its rules and length budget, write its output file and \`STATUS.md\`, and pause for user approval at every approval gate.`,
    '- Suggest starting a fresh Devin session with `dev-team-resume` whenever context gets long or before a cold fresh-eyes review.',
  ].join('\n')

  for (const wf of core.workflows) {
    const skillName = `dev-team-${wf.slug}`
    const fm = [
      '---',
      `name: ${skillName}`,
      `description: ${yamlScalar(wf.meta.description)}`,
      '---',
      '',
    ]
    const rendered = renderWorkflowBody(wf.body, {
      argumentsLine: 'Apply this workflow to the feature, bug, or arguments requested by the user.',
      agentPrefix: 'dev-team-',
      delegationNote,
      resumeCmd: 'dev-team-resume',
      standardsDir: `${prefix}skills/fresh-eyes-review/references`,
    })
    files.set(`${prefix}skills/${skillName}/SKILL.md`, fm.join('\n') + rendered)
  }

  copySkillsInto(files, core.skills, `${prefix}skills`)

  files.set(
    'AGENTS.md',
    [
      SECTION_START,
      '# Dev Team Pipeline (Devin)',
      '',
      'When the user asks to build a feature, fix a bug with the dev team, or resume a `docs/team/<slug>/` run:',
      `- Activate the matching skill in \`${prefix}skills/\`: \`dev-team-build-feature\`, \`dev-team-fix-bug\`, \`dev-team-resume\`, or \`dev-team-models\`.`,
      `- Load role instructions on demand from \`${prefix}roles/dev-team-<role>.md\` rather than reading every role upfront.`,
      '- Store all inter-agent handoffs in `docs/team/<slug>/` (`STATUS.md`, `01-research.md` ... `09-marketing-brief.md`) plus shared `docs/team/PROJECT-MAP.md` and `docs/team/LESSONS.md`.',
      `- Use \`${prefix}skills/code-graph/SKILL.md\` (\`graphify\`) before reading whole source files whenever \`graphify-out/graph.json\` is present.`,
      SECTION_END,
      '',
    ].join('\n'),
  )

  return files
}

export function buildAdapterFiles(ide, core, options = {}) {
  switch (ide) {
    case 'claude':
      return buildClaudeFiles(core, options)
    case 'antigravity':
      return buildAntigravityFiles(core, options)
    case 'opencode':
      return buildOpenCodeFiles(core, options)
    case 'cursor':
      return buildCursorFiles(core, options)
    case 'vscode':
      return buildVSCodeCopilotFiles(core, options)
    case 'windsurf':
      return buildWindsurfFiles(core, options)
    case 'roo':
      return buildRooFiles(core, options)
    case 'cline':
      return buildClineFiles(core, options)
    case 'devin':
      return buildDevinFiles(core, options)
    default:
      throw new Error(`Unsupported IDE "${ide}". Supported: ${SUPPORTED_IDES.join(', ')}`)
  }
}

const parseJson = text => JSON.parse(text.replace(/^\uFEFF/, ''))

/**
 * Adds our entries to a user's JSON config. An entry the user already has
 * under the same name stays as it is. Returns null when the existing file is
 * not plain JSON (comments, YAML, a typo): the caller must then leave it alone.
 */
export function mergeJsonConfig(existingText, incomingText, relPath) {
  const incoming = JSON.parse(incomingText)
  let existing
  try {
    existing = existingText.trim() === '' ? {} : parseJson(existingText)
  } catch {
    return null
  }
  if (existing === null || typeof existing !== 'object' || Array.isArray(existing)) return null

  if (relPath.endsWith('.roomodes')) {
    // The dev-team-* modes are ours, so a re-install updates them.
    const incomingSlugs = new Set(incoming.customModes.map(m => m.slug))
    const kept = (existing.customModes ?? []).filter(m => !incomingSlugs.has(m.slug))
    existing.customModes = [...kept, ...incoming.customModes]
  } else {
    const key = ['mcp', 'servers', 'mcpServers'].find(name => incoming[name])
    if (incoming.$schema) existing.$schema ??= incoming.$schema
    existing[key] = { ...incoming[key], ...existing[key] }
  }

  return JSON.stringify(existing, null, 2) + '\n'
}

const SECTION_START = '<!-- dev-team:start -->'
const SECTION_END = '<!-- dev-team:end -->'

/** Puts our marked section into a user's Markdown file, replacing an earlier copy of it. */
export function mergeMarkedSection(existingText, incomingText) {
  const start = existingText.indexOf(SECTION_START)
  const end = existingText.indexOf(SECTION_END)
  if (start >= 0 && end > start) {
    return existingText.slice(0, start) + incomingText.trimEnd() + existingText.slice(end + SECTION_END.length)
  }

  // A file that is only our section, from a version that did not mark it.
  const bare = incomingText.replace(SECTION_START, '').replace(SECTION_END, '').trim()
  const existing = existingText.trim()
  if (existing === '' || existing === bare) return incomingText

  return `${existingText.trimEnd()}\n\n${incomingText}`
}

const MERGEABLE_JSON = new Set([
  '.mcp.json',
  'mcp_config.json',
  'opencode.json',
  '.cursor/mcp.json',
  '.vscode/mcp.json',
  '.roo/mcp.json',
  '.roomodes',
])

/** `.vscode/mcp.json` → `.vscode/mcp.dev-team.json`; `.roomodes` → `.roomodes.dev-team`. */
const besideName = relPath =>
  relPath.endsWith('.json') ? relPath.replace(/\.json$/, '.dev-team.json') : `${relPath}.dev-team`

/**
 * Writes the files. With `mergeConfigs`, files a user may already own are
 * merged; one that cannot be merged is left untouched, ours is written beside
 * it, and the pair is reported in `skipped`.
 */
export function writeFilesMap(targetDir, filesMap, { mergeConfigs = true } = {}) {
  const written = []
  const skipped = []
  for (const [relPath, content] of filesMap.entries()) {
    let outPath = relPath
    let out = content
    const existingPath = path.join(targetDir, ...relPath.split('/'))

    if (mergeConfigs && fs.existsSync(existingPath)) {
      const existing = () => fs.readFileSync(existingPath, 'utf8')
      if (MERGEABLE_JSON.has(relPath)) {
        out = mergeJsonConfig(existing(), content, relPath)
        if (out === null) {
          out = content
          outPath = besideName(relPath)
          skipped.push({ existing: relPath, ours: outPath })
        }
      } else if (relPath === 'AGENTS.md') {
        out = mergeMarkedSection(existing(), content)
      }
    }

    const fullPath = path.join(targetDir, ...outPath.split('/'))
    fs.mkdirSync(path.dirname(fullPath), { recursive: true })
    fs.writeFileSync(fullPath, out, 'utf8')
    written.push(outPath)
  }

  return { written, skipped }
}
