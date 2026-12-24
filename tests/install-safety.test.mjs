import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { buildAdapterFiles, loadCore, SUPPORTED_IDES } from '../scripts/adapters.mjs'

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CLI_PATH = path.join(PLUGIN_ROOT, 'bin', 'dev-team.mjs')

/** Installs into a throwaway project seeded with `seed` files; returns a reader and the CLI output. */
function installInto(t, ide, seed = {}, times = 1) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dev-team-safety-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  for (const [rel, text] of Object.entries(seed)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
    fs.writeFileSync(path.join(dir, rel), text)
  }
  let output = ''
  for (let i = 0; i < times; i++) {
    const ran = spawnSync(process.execPath, [CLI_PATH, 'init', '--ide', ide, '--target', dir], { encoding: 'utf8' })
    assert.equal(ran.status, 0, ran.stderr)
    output = ran.stdout + ran.stderr
  }

  return {
    output,
    exists: rel => fs.existsSync(path.join(dir, rel)),
    read: rel => fs.readFileSync(path.join(dir, rel), 'utf8'),
    list: rel => fs.readdirSync(path.join(dir, rel)),
  }
}

test('a config the installer cannot parse is left byte-for-byte alone, with ours beside it', t => {
  const commented = '{\n  // my servers\n  "servers": { "mine": { "command": "my-server" } }\n}\n'
  const vscode = installInto(t, 'vscode', { '.vscode/mcp.json': commented })
  assert.equal(vscode.read('.vscode/mcp.json'), commented)
  assert.ok(JSON.parse(vscode.read('.vscode/mcp.dev-team.json')).servers.perplexity)
  assert.match(vscode.output, /mcp\.dev-team\.json/)

  const yamlModes = 'customModes:\n  - slug: mine\n'
  const roo = installInto(t, 'roo', { '.roomodes': yamlModes })
  assert.equal(roo.read('.roomodes'), yamlModes)
  assert.equal(JSON.parse(roo.read('.roomodes.dev-team')).customModes.length, 10)
})

test('merging keeps the user\'s own entries, even one that shares our name', t => {
  const mine = { model: 'x/y', mcp: { perplexity: { type: 'local', command: ['my-wrapper'], enabled: true }, other: { type: 'local' } } }
  const got = JSON.parse(installInto(t, 'opencode', { 'opencode.json': '\uFEFF' + JSON.stringify(mine) }).read('opencode.json'))
  assert.equal(got.model, 'x/y')
  assert.deepEqual(got.mcp.perplexity, mine.mcp.perplexity)
  assert.deepEqual(got.mcp.other, mine.mcp.other)
})

test('an existing AGENTS.md keeps its text, and re-installing does not repeat ours', t => {
  const run = installInto(t, 'devin', { 'AGENTS.md': '# My rules\n\nUse tabs.\n' }, 2)
  const text = run.read('AGENTS.md')
  assert.ok(text.startsWith('# My rules\n\nUse tabs.\n'))
  assert.equal(text.match(/# Dev Team Pipeline/g).length, 1)
})

test('a Claude workspace install keeps the user\'s agents and calls only names it installed', t => {
  const run = installInto(t, 'claude', { '.claude/agents/code-reviewer.md': 'MY OWN REVIEWER' })
  assert.equal(run.read('.claude/agents/code-reviewer.md'), 'MY OWN REVIEWER')

  const agents = new Set(run.list('.claude/agents').map(name => name.replace(/\.md$/, '')))
  const commands = run.list('.claude/commands')
  assert.ok(commands.includes('dev-team-build-feature.md'))
  for (const file of commands) {
    const text = run.read(`.claude/commands/${file}`)
    assert.doesNotMatch(text, /dev-team:|team-tools\.json|CLAUDE_PLUGIN_ROOT/, `${file} refers to plugin-only parts`)
    for (const [name] of text.matchAll(/dev-team-(?:research-analyst|product-manager|fresh-eyes-reviewer|ux-designer|software-engineer|qa-engineer|code-reviewer|technical-writer|product-marketing-manager)\b/g)) {
      assert.ok(agents.has(name), `${file} calls ${name}, which is not installed`)
    }
  }
  assert.match(run.read('.claude/agents/dev-team-qa-engineer.md'), /^---\nname: dev-team-qa-engineer$/m)
  assert.ok(run.exists('.claude/skills/fresh-eyes-review/references/zoom-out-standard.md'))
})

test('the package declares the license its LICENSE file contains', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, 'package.json'), 'utf8'))
  assert.match(fs.readFileSync(path.join(PLUGIN_ROOT, 'LICENSE'), 'utf8'), /Apache License\s+Version 2\.0/)
  assert.equal(pkg.license, 'Apache-2.0')
})

test('every target ships the pro-lite mode with its reduced team', () => {
  const core = loadCore(PLUGIN_ROOT)
  for (const ide of SUPPORTED_IDES) {
    const all = [...buildAdapterFiles(ide, core).entries()]
    const [, pipeline] = all.find(([rel]) => /build-feature/.test(rel))
    const rows = Object.fromEntries(
      pipeline.split('\n').filter(line => /^\| (Step|[1-9])/.test(line)).map(line => {
        const cells = line.split('|').slice(1, -1).map(cell => cell.trim())

        return [cells[0], cells]
      }),
    )
    const at = rows.Step.indexOf('pro-lite')
    assert.ok(at > 0, `${ide}: no pro-lite column`)
    const same = rows.Step.indexOf('standard')
    for (const step of ['1 Research', '2 Spec', '4 UX design', '5 Build', '8 Docs']) {
      assert.equal(rows[step][at], rows[step][same], `${ide}: ${step} should match standard`)
    }
    assert.equal(rows['3 Fresh-eyes review'][at], 'Build-readiness only')
    assert.match(rows['6 Test'][at], /one QA pass/)
    assert.match(rows['7 Review'][at], /^Zoom-out only/)
    assert.equal(rows['9 Marketing brief'][at], 'skip')
  }
})
