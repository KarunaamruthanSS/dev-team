import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'dev-team',
  component: 'Pane',
  requestId: 'dev-team',
  props: {
    title: 'Dev Team',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

test('an empty board explains how to start, on every surface', async ($, on) => {
  on('clock.now', () => ({ value: 1_000_000 }))
  on('clock.every', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'dev-team' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /Nobody has started yet/ }))?.text).toBe('Nobody has started yet.')
    expect(await ui.find({ type: 'Text', text: /Research Analyst/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /Goldfish Review Board/ })).toBeTruthy()
    await ui.unmount()
  }
})

const ONE = [{ role: 'user', text: 'Build the timer', toolUses: [] }]

test('a compaction during a run keeps the run log, and none adds nothing', async ($, on) => {
  const seen: (string | undefined)[] = []
  on('clock.now', () => ({ value: 1_000_000 }))
  on('tool.call', () => ({ result: {} }))
  on('session.compact', (_, e) => {
    seen.push(e.instructions)

    return { messages: e.messages }
  })

  await $.session.compact({ trigger: 'manual', messages: ONE } as never)
  await $.tool.call({ tool: 'Write', file_path: 'C:/p/docs/team/demo-run/STATUS.md', content: 'Step 1 done' })
  await $.session.compact({ trigger: 'manual', messages: ONE } as never)

  expect(seen[0]).toBeUndefined()
  expect(seen[1]).toContain('docs/team/demo-run/STATUS.md')
})

test('a working agent shows its task and current step, then done', async ($, on) => {
  let clock = 1_000_000
  on('clock.now', () => ({ value: clock }))
  on('clock.every', () => ({ value: undefined }))
  on('agent.list', () => ({ value: [] }))
  on('command.register', () => ({ value: { command: 'dev-team' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.spawn', () => ({ model: 'claude-opus-5-5', agentId: 'a1' }))
  on('tool.call', () => ({ result: {} }))
  on('agent.report', () => ({ text: 'ok', review: 'none' }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  // Only the fields the dashboard reads; the engine fills in the rest.
  await $.agent.spawn({
    prompt: 'Test the checkout',
    description: 'Test checkout flow',
    subagentType: 'dev-team:qa-engineer',
  } as never)
  await $.tool.call({ tool: 'Bash', command: 'npm test', agentId: 'a1' })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /Task: Test checkout flow/ }))?.text).toBe('Task: Test checkout flow')
    expect((await ui.find({ type: 'Text', text: /Running the tests/ }))?.text).toBe('→ Running the tests')
    expect((await ui.find({ type: 'Text', text: /1 working now/ }))?.text).toContain('1 working now')
    expect((await ui.find({ type: 'Text', text: /^Model:/ }))?.text).toBe('Model: claude-opus-5-5')
    await ui.unmount()
  }

  clock += 180_000
  await $.agent.report({
    agentId: 'a1',
    subagentType: 'dev-team:qa-engineer',
    provider: { plugin: 'dev-team', tier: 'user' },
    status: 'completed',
    text: 'VERDICT: PASS',
  })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /Last job/ }))?.text).toBe('Last job: Test checkout flow · took 3m · claude-opus-5-5')
  expect((await ui.find({ type: 'Text', text: /1 job done/ }))?.text).toContain('1 job done')
  expect((await ui.find({ type: 'Text', text: /QA Engineer finished/ }))?.text).toContain('🧪 QA Engineer finished “Test checkout flow” in 3m')
  await ui.unmount()
})

import { lensOf, modeOf } from './roster'
import { isListed, isTeamAgent, parseTeamTools } from './team-tools'

test('the shared tool list matches names and patterns, and fails open', async () => {
  const list = parseTeamTools(JSON.stringify({ enabled: true, tools: ['Read', 'mcp__*playwright*', 'mcp__plugin_dev-team_perplexity__*'] }))
  expect(list).not.toBeNull()
  if (list === null) return
  expect(isListed(list, 'Read')).toBe(true)
  expect(isListed(list, 'ReadMore')).toBe(false)
  expect(isListed(list, 'mcp__plugin_playwright_playwright__browser_click')).toBe(true)
  expect(isListed(list, 'mcp__plugin_dev-team_perplexity__perplexity_ask')).toBe(true)
  expect(isListed(list, 'mcp__neon__run_sql')).toBe(false)
  // Off, empty or broken: no list, so agents are offered every tool.
  expect(parseTeamTools(JSON.stringify({ enabled: false, tools: ['Read'] }))).toBeNull()
  expect(parseTeamTools(JSON.stringify({ enabled: true, tools: [] }))).toBeNull()
  expect(parseTeamTools('{ not json')).toBeNull()
  expect(isTeamAgent('dev-team:qa-engineer')).toBe(true)
  expect(isTeamAgent('egm:egm-zoom-out')).toBe(false)
  expect(isTeamAgent(undefined)).toBe(false)
})

test('a team agent is offered only listed tools; others see everything', async ($, on) => {
  on('clock.now', () => ({ value: 1_000_000 }))
  on('fs.read', () => ({ value: JSON.stringify({ enabled: true, tools: ['Read', 'Grep'] }) }))
  on('tool.offer', () => ({ isOffered: true }))
  const ask = (tool: string, subagentType?: string) =>
    $.tool.offer({ tool, for: 'list', subagentType, agentId: subagentType ? 'a1' : undefined, provider: { plugin: 'engine', tier: 'core' } } as never)

  expect((await ask('Read', 'dev-team:technical-writer')).isOffered).toBe(true)
  expect((await ask('mcp__neon__run_sql', 'dev-team:technical-writer')).isOffered).toBe(false)
  expect((await ask('mcp__neon__run_sql', 'egm:egm-zoom-out')).isOffered).toBe(true)
  expect((await ask('mcp__neon__run_sql')).isOffered).toBe(true)
})

test('a pro-lite run names each reviewer, leaves out what it skips, and can finish', async ($, on) => {
  let next = 0
  on('clock.now', () => ({ value: 1_000_000 }))
  on('tool.call', () => ({ result: {} }))
  on('agent.spawn', () => ({ model: 'm', agentId: `a${++next}` }))
  on('agent.report', () => ({ text: 'ok', review: 'none' }))
  const start = (type: string, description: string, prompt = '') =>
    $.agent.spawn({ subagentType: `dev-team:${type}`, description, prompt } as never)
  const finish = (agentId: string) =>
    $.agent.report({ agentId, subagentType: 'x', provider: { plugin: 'dev-team', tier: 'user' }, status: 'completed', text: '' })
  const job = async (type: string, description: string, prompt?: string) => {
    await start(type, description, prompt)
    await finish(`a${next}`)
  }

  await $.tool.call({ tool: 'Write', file_path: 'C:/p/docs/team/timer/STATUS.md', content: '# STATUS\n- Mode: pro-lite.\n' })
  await job('research-analyst', 'Research timers')
  await job('product-manager', 'Write the spec')
  await job('fresh-eyes-reviewer', 'Review the spec', 'Lens: `build-readiness`. Review 02-spec.md')
  await job('ux-designer', 'Design the page')
  await job('software-engineer', 'Build it')
  await job('qa-engineer', 'Test it')

  let ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /^🧰 Build-readiness Reviewer$/ })).toBeTruthy()
  expect((await ui.find({ type: 'Text', text: /pro-lite mode/ }))?.text).toContain('Feature: timer')
  expect(await ui.find({ type: 'Text', text: /^Not used in pro-lite$/ })).toBeTruthy()
  expect((await ui.find({ text: /steps done/ }))?.text).toContain('6 of 8 steps done')
  await ui.unmount()

  await job('fresh-eyes-reviewer', 'Review the build', 'Lens: `zoom-out`. Review the implemented change')
  await job('technical-writer', 'Write the docs')
  ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /^🔭 Zoom-out Reviewer \(the build\)$/ })).toBeTruthy()
  expect((await ui.find({ text: /steps done/ }))?.text).toContain('8 of 8 steps done')
  await ui.unmount()
})

test('modes and lenses are read from how the team writes them', async () => {
  expect(modeOf('- Mode: standard. Scheduled run')).toBe('standard')
  expect(modeOf('**Mode:** `pro-lite`')).toBe('pro-lite')
  expect(modeOf('- Mode: lite')).toBe('lite')
  expect(modeOf('No mode was chosen; the full spec follows')).toBeUndefined()
  expect(lensOf('Lens: `zoom-out`. Not build-readiness.', '')).toBe('zoom-out')
  expect(lensOf('Review this', 'Zoom-out check of the build')).toBe('zoom-out')
  expect(lensOf('Review this', 'Review the spec')).toBeUndefined()
})
