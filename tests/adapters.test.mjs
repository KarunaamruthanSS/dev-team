import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import {
  buildAdapterFiles,
  loadCore,
  mergeJsonConfig,
  parseMarkdownWithFrontmatter,
  SUPPORTED_IDES,
} from '../scripts/adapters.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PLUGIN_ROOT = path.resolve(__dirname, '..')
const CLI_PATH = path.join(PLUGIN_ROOT, 'bin', 'dev-team.mjs')

test('core loads 9 agents, 4 workflows, and 3 skills without legacy egm paths', () => {
  const core = loadCore(PLUGIN_ROOT)
  assert.equal(core.agents.length, 9)
  assert.equal(core.workflows.length, 4)
  assert.deepEqual(
    core.skills.map(s => s.name),
    ['code-graph', 'fresh-eyes-review', 'perplexity-research'],
  )

  for (const wf of core.workflows) {
    assert.doesNotMatch(wf.body, /\.claude\/plugins\/cache\/egm/)
  }
})

test('every IDE adapter renders cleanly with zero unresolved placeholders or leaked Claude jargon', () => {
  const core = loadCore(PLUGIN_ROOT)

  for (const ide of SUPPORTED_IDES) {
    const files = buildAdapterFiles(ide, core, {
      scope: ide === 'antigravity' ? 'plugin' : 'workspace',
    })
    assert.ok(files.size > 0, `${ide} produced no files`)

    for (const [relPath, content] of files.entries()) {
      assert.doesNotMatch(content, /\{\{[A-Z_]+\}\}/, `${ide}:${relPath} has unresolved placeholder`)
      assert.doesNotMatch(content, /\.claude\/plugins\/cache\/egm/, `${ide}:${relPath} references legacy egm cache`)

      if (relPath.endsWith('.json') || relPath === '.roomodes') {
        assert.doesNotThrow(() => JSON.parse(content), `${ide}:${relPath} must be valid JSON`)
      }

      if (ide !== 'claude' && !relPath.endsWith('models.md') && !relPath.endsWith('models/SKILL.md') && !relPath.endsWith('models.prompt.md')) {
        assert.doesNotMatch(content, /AskUserQuestion/, `${ide}:${relPath} leaked AskUserQuestion`)
        assert.doesNotMatch(content, /SendMessage/, `${ide}:${relPath} leaked SendMessage`)
        assert.doesNotMatch(content, /CLAUDE_PLUGIN_ROOT/, `${ide}:${relPath} leaked CLAUDE_PLUGIN_ROOT`)
        assert.doesNotMatch(content, /omitClaudeMd/, `${ide}:${relPath} leaked omitClaudeMd`)
      }
    }
  }
})

test('OpenCode bundle conforms to opencode.json and .opencode/{agents,commands,skills} schema', () => {
  const core = loadCore(PLUGIN_ROOT)
  const files = buildAdapterFiles('opencode', core)

  const opencodeConfig = JSON.parse(files.get('opencode.json'))
  assert.equal(opencodeConfig.$schema, 'https://opencode.ai/config.json')
  assert.equal(opencodeConfig.mcp.perplexity.type, 'local')
  assert.equal(typeof opencodeConfig.mcp.perplexity.enabled, 'boolean')
  assert.deepEqual(opencodeConfig.mcp.perplexity.command, ['npx', '-y', '@perplexity-ai/mcp-server'])
  assert.equal(opencodeConfig.mcp.perplexity.environment.PERPLEXITY_API_KEY, '{env:PERPLEXITY_API_KEY}')

  const reviewerText = files.get('.opencode/agents/dev-team-fresh-eyes-reviewer.md')
  assert.ok(reviewerText)
  assert.match(reviewerText, /mode: subagent/)
  assert.match(reviewerText, /permission:\n  edit: deny/)

  const buildCmd = files.get('.opencode/commands/dev-team-build-feature.md')
  assert.ok(buildCmd)
  assert.match(buildCmd, /\$ARGUMENTS/)
  assert.ok(files.has('.opencode/skills/fresh-eyes-review/SKILL.md'))
  assert.ok(files.has('.opencode/skills/fresh-eyes-review/references/zoom-out-standard.md'))
})

test('Antigravity plugin and workspace bundles strictly match Antigravity plugin/agent schemas', () => {
  const core = loadCore(PLUGIN_ROOT)
  const pluginFiles = buildAdapterFiles('antigravity', core, { scope: 'plugin' })

  const manifest = JSON.parse(pluginFiles.get('plugin.json'))
  const allowedKeys = new Set([
    'name',
    'description',
    'logo',
    'suggestedPrompts',
    'displayName',
    'version',
    'author',
    'homepage',
    'repository',
    'disabled',
  ])
  for (const key of Object.keys(manifest)) {
    assert.ok(allowedKeys.has(key), `Unexpected Antigravity plugin.json key: ${key}`)
  }

  const mcp = JSON.parse(pluginFiles.get('mcp_config.json'))
  assert.ok(mcp.mcpServers['dev-team-perplexity'])
  assert.equal(mcp.mcpServers['dev-team-perplexity'].env, undefined)

  // Plugin rules/AGENTS.md must have no frontmatter
  assert.ok(!pluginFiles.get('rules/AGENTS.md').startsWith('---'))

  // Subagents must declare subagent: true, mainAgent: false, and native tools
  const eng = parseMarkdownWithFrontmatter(pluginFiles.get('agents/dev-team-software-engineer.md'))
  assert.equal(eng.meta.subagent, true)
  assert.equal(eng.meta.mainAgent, false)
  assert.match(String(eng.meta.tools), /read_file/)

  // Workspace mode puts customizations under .agents/ with frontmatter rules
  const wsFiles = buildAdapterFiles('antigravity', core, { scope: 'workspace' })
  assert.ok(!wsFiles.has('plugin.json'))
  assert.match(wsFiles.get('.agents/rules/dev-team.md'), /^---\ntrigger: model_decision/)
})

test('VS Code Copilot, Cursor, Windsurf, Roo Code, and Cline schemas and JSON merges work end-to-end', () => {
  const core = loadCore(PLUGIN_ROOT)

  const vscodeFiles = buildAdapterFiles('vscode', core)
  const vscodeMcp = JSON.parse(vscodeFiles.get('.vscode/mcp.json'))
  assert.ok(vscodeMcp.servers.perplexity)
  assert.equal(vscodeMcp.mcpServers, undefined)
  assert.ok(vscodeFiles.has('.github/agents/dev-team-software-engineer.agent.md'))
  assert.ok(vscodeFiles.has('.github/prompts/dev-team-build-feature.prompt.md'))

  const rooFiles = buildAdapterFiles('roo', core)
  const roomodes = JSON.parse(rooFiles.get('.roomodes'))
  assert.equal(roomodes.customModes.length, 10) // 1 manager + 9 roles

  // Test non-destructive JSON merging on install
  const mergedOpenCode = JSON.parse(
    mergeJsonConfig(
      JSON.stringify({ model: 'anthropic/claude-sonnet-4-5', mcp: { github: { type: 'local', command: ['gh-mcp'] } } }),
      JSON.stringify({ $schema: 'https://opencode.ai/config.json', mcp: { perplexity: { type: 'local', command: ['npx'] } } }),
      'opencode.json',
    ),
  )
  assert.equal(mergedOpenCode.model, 'anthropic/claude-sonnet-4-5')
  assert.ok(mergedOpenCode.mcp.github)
  assert.ok(mergedOpenCode.mcp.perplexity)

  // Test CLI init into a temporary project directory for opencode + cursor + devin
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dev-team-test-'))
  try {
    execFileSync(process.execPath, [CLI_PATH, 'init', '--ide', 'opencode,cursor,devin', '--target', tmpDir], {
      stdio: 'pipe',
    })
    assert.ok(fs.existsSync(path.join(tmpDir, 'opencode.json')))
    assert.ok(fs.existsSync(path.join(tmpDir, '.opencode', 'agents', 'dev-team-software-engineer.md')))
    assert.ok(fs.existsSync(path.join(tmpDir, '.cursor', 'commands', 'dev-team-build-feature.md')))
    assert.ok(fs.existsSync(path.join(tmpDir, 'AGENTS.md')))
    assert.ok(fs.existsSync(path.join(tmpDir, '.devin', 'roles', 'dev-team-software-engineer.md')))
    assert.ok(fs.existsSync(path.join(tmpDir, '.devin', 'skills', 'dev-team-build-feature', 'SKILL.md')))
    assert.ok(
      fs.existsSync(path.join(tmpDir, '.devin', 'skills', 'fresh-eyes-review', 'references', 'zoom-out-standard.md')),
    )
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }

  // Test Devin global scope layout
  const devinGlobal = buildAdapterFiles('devin', core, { scope: 'global' })
  assert.ok(devinGlobal.has('AGENTS.md'))
  assert.ok(devinGlobal.has('roles/dev-team-software-engineer.md'))
  assert.ok(devinGlobal.has('skills/dev-team-build-feature/SKILL.md'))
})
