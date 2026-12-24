// Who is on the team, and how to say what they are doing in plain words.

export type Member = {
  /** The agent's name without its plugin prefix. */
  key: string
  title: string
  icon: string
  /** What this person does, in one plain sentence. */
  role: string
  /** Their step in the pipeline (1–9). */
  step?: number
}

export type Kind = 'team' | 'board' | 'helper'

export const LEAD = {
  title: 'Engineering Manager',
  icon: '🧭',
  role: 'Runs the pipeline, hands out the work and asks you before anything big.',
}

export const STEPS = 9

export const MEMBERS: Member[] = [
  {
    key: 'research-analyst',
    title: 'Research Analyst',
    icon: '🔎',
    step: 1,
    role: 'Researches users, competitors and technology with Perplexity, and cites sources.',
  },
  {
    key: 'product-manager',
    title: 'Product Manager',
    icon: '📋',
    step: 2,
    role: 'Turns the idea into a clear spec with testable acceptance criteria.',
  },
  {
    key: 'ux-designer',
    title: 'UX Designer',
    icon: '🎨',
    step: 4,
    role: 'Designs the screens, flows and wording, and checks accessibility.',
  },
  {
    key: 'software-engineer',
    title: 'Software Engineer',
    icon: '💻',
    step: 5,
    role: 'Writes the code, test-first, exactly to the approved spec.',
  },
  {
    key: 'qa-engineer',
    title: 'QA Engineer',
    icon: '🧪',
    step: 6,
    role: 'Tests every acceptance criterion and reports bugs with steps to reproduce.',
  },
  {
    key: 'code-reviewer',
    title: 'Code Reviewer',
    icon: '🛡️',
    step: 7,
    role: 'Checks the code for bugs, security holes and needless complexity.',
  },
  {
    key: 'technical-writer',
    title: 'Technical Writer',
    icon: '📝',
    step: 8,
    role: 'Writes the README, how-to guides and changelog.',
  },
  {
    key: 'product-marketing-manager',
    title: 'Product Marketing Manager',
    icon: '📣',
    step: 9,
    role: 'Explains what was built in plain, customer-facing language.',
  },
]

/** The Goldfish Review Board: step 3, plus the Zoom-out check at step 7. */
export const BOARD_STEP = 3

export const BOARD_ROLE =
  'Fresh-eyes reviewers. They read only the document and the code, never our chat, so they catch what we took for granted.'

export const BOARD: Member[] = [
  { key: 'fresh-eyes-reviewer', title: 'Fresh-Eyes Reviewer', icon: '🐟', role: 'Reviews specs, diagnoses and code cold against a single quality standard.' },
  { key: 'egm-zoom-out', title: 'Zoom-out Reviewer', icon: '🔭', role: 'Is this the simplest thing that solves the real problem?' },
  { key: 'egm-comprehension', title: 'Fresh-eyes Reader', icon: '👀', role: 'Reads the spec cold and explains it back.' },
  { key: 'egm-design', title: 'Design Critic', icon: '🏛️', role: 'Challenges the design and its trade-offs.' },
  { key: 'egm-implementation-readiness', title: 'Build-readiness Reviewer', icon: '🧰', role: 'Could an engineer build this without guessing?' },
  { key: 'egm-codebase-details', title: 'Code-facts Checker', icon: '🔬', role: 'Does the spec match the real code?' },
  { key: 'egm-inventive-catalyst', title: 'Inventive Catalyst', icon: '💡', role: 'Looks for a way out of false trade-offs.' },
  { key: 'egm-structural', title: 'Structure Editor', icon: '🧱', role: 'Is the document complete and well organised?' },
  { key: 'egm-style', title: 'Style Editor', icon: '✍️', role: 'Is the writing clear and direct?' },
  { key: 'egm-synthesizer', title: 'Review Synthesizer', icon: '🧩', role: 'Merges the reviewers’ findings.' },
]

/** One fresh-eyes reviewer agent works through one of these lenses at a time. */
const LENSES: Record<string, Pick<Member, 'title' | 'icon' | 'role'>> = {
  'zoom-out': { title: 'Zoom-out Reviewer', icon: '🔭', role: 'Is this the simplest thing that solves the real problem?' },
  'build-readiness': { title: 'Build-readiness Reviewer', icon: '🧰', role: 'Could an engineer build this without guessing?' },
  comprehension: { title: 'Fresh-eyes Reader', icon: '👀', role: 'Reads the spec cold and explains it back.' },
  'design-critic': { title: 'Design Critic', icon: '🏛️', role: 'Challenges the design and its trade-offs.' },
  'codebase-details': { title: 'Code-facts Checker', icon: '🔬', role: 'Does the document match the real code?' },
}

const LENS_NAMES = Object.keys(LENSES).join('|')

/** The lens a reviewer's brief names ("Lens: `zoom-out`"), else one its short task names. */
export function lensOf(brief: string, task: string): string | undefined {
  const named = new RegExp(`\\blens\\b[^a-z]{0,8}(${LENS_NAMES})\\b`, 'i').exec(brief)
  const hinted = new RegExp(`\\b(${LENS_NAMES})\\b`, 'i').exec(task.replace(/ /g, '-'))

  return (named ?? hinted)?.[1]?.toLowerCase()
}

/** The mode a run's log or brief states ("- Mode: pro-lite"). */
export function modeOf(text: string): string | undefined {
  return /\bmode\b[^a-z\n]{0,12}(pro-lite|lite|standard|full)\b/i.exec(text)?.[1]?.toLowerCase()
}

/** Steps a mode leaves out on purpose. */
export const SKIPPED: Record<string, number[]> = { lite: [1, 4, 9], 'pro-lite': [9] }

/** Who did one job: a reviewer goes by its lens, anyone else by their role. */
export function whoDid(run: { type: string; lens?: string; isBuildReview?: boolean }): Member {
  const { member } = classify(run.type)
  const lens = run.lens === undefined ? undefined : LENSES[run.lens]
  if (lens === undefined) return member

  return run.isBuildReview === true
    ? { ...lens, key: `${run.lens}-build`, title: `${lens.title} (the build)` }
    : { ...lens, key: `${run.lens}` }
}

const HELPERS: Record<string, string> = {
  explore: 'Code Scout',
  plan: 'Planning Helper',
  'general-purpose': 'General Helper',
  'code-explorer': 'Code Explorer',
  'code-architect': 'Code Architect',
  'code-simplifier': 'Code Simplifier',
  'silent-failure-hunter': 'Silent-failure Hunter',
  'pr-test-analyzer': 'Test-coverage Analyst',
  'comment-analyzer': 'Comment Checker',
  'type-design-analyzer': 'Type-design Analyst',
  fork: 'Copy of the Engineering Manager',
}

/** Splits `plugin:name` into its parts; a bare name has no plugin. */
function parts(type: string): { plugin: string; name: string } {
  const at = type.lastIndexOf(':')

  return at < 0
    ? { plugin: '', name: type.toLowerCase() }
    : { plugin: type.slice(0, at), name: type.slice(at + 1).toLowerCase() }
}

/** Who an agent type is on this team. */
export function classify(type: string): { kind: Kind; member: Member } {
  const { plugin, name } = parts(type)

  if (plugin === '' || plugin === 'dev-team') {
    const member = MEMBERS.find(one => one.key === name)
    if (member) return { kind: 'team', member }
  }

  if (plugin === '' || plugin === 'egm' || plugin === 'dev-team') {
    const member = BOARD.find(one => one.key === name)
    if (member) return { kind: 'board', member }
  }

  const title = HELPERS[name] ?? `Helper (${name})`

  return {
    kind: 'helper',
    member: { key: type, title, icon: '🤝', role: 'Called in for a one-off job.' },
  }
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '')

const fileName = (value: unknown): string => {
  const path = text(value)

  return path === '' ? 'a file' : (path.split(/[\\/]/).pop() ?? path)
}

const clip = (value: string, room = 48): string =>
  value.length > room ? `${value.slice(0, room - 1)}…` : value

function commandStep(command: string): string {
  const c = command.toLowerCase()

  if (/\bgraphify(\.exe)?\s+update\b/.test(c)) return 'Refreshing the code graph'
  if (/\bgraphify\b/.test(c)) return 'Looking it up in the code graph'
  if (/\b(test|jest|vitest|pytest|mocha|playwright|cypress)\b/.test(c)) return 'Running the tests'
  if (/\b(npm|pnpm|yarn|pip|bun)\s+(i|install|add)\b/.test(c)) return 'Installing packages'
  if (/\b(lint|eslint|ruff|prettier)\b/.test(c)) return 'Checking code style'
  if (/\b(build|tsc|compile)\b/.test(c)) return 'Building the project'
  if (/^\s*git\b/.test(c)) return 'Checking the code history'
  if (/\b(dev|start|serve)\b/.test(c)) return 'Starting the app'

  return 'Running a command'
}

function mcpStep(tool: string): string {
  const t = tool.toLowerCase()

  if (t.includes('perplexity')) {
    return t.includes('research') ? 'Doing deep research with Perplexity' : 'Asking Perplexity'
  }
  if (t.includes('playwright')) return 'Testing the app in a browser'
  if (t.includes('claude_browser')) return 'Checking the app in the browser'
  if (t.includes('context7')) return 'Looking up library documentation'
  if (t.includes('github')) return 'Working on GitHub'

  const server = tool.split('__')[1] ?? 'connected'

  return `Using ${server} tools`
}

/** One tool call, said as a person would say it. */
export function describeStep(tool: string, args: Record<string, unknown>): string {
  switch (tool) {
    case 'Read':
      return `Reading ${fileName(args.file_path)}`
    case 'Write':
      return `Writing ${fileName(args.file_path)}`
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit':
      return `Editing ${fileName(args.file_path ?? args.notebook_path)}`
    case 'Grep':
    case 'Glob':
      return 'Searching the code'
    case 'Bash':
    case 'PowerShell':
      return commandStep(text(args.command))
    case 'WebSearch':
      return `Searching the web for “${clip(text(args.query), 40)}”`
    case 'WebFetch':
      return 'Reading a web page'
    case 'Skill':
      return `Using the ${text(args.skill) || 'a'} skill`
    case 'Agent':
    case 'Task':
      return `Briefing the ${classify(text(args.subagent_type) || 'general-purpose').member.title}`
    case 'TodoWrite':
      return 'Updating the to-do list'
    case 'AskUserQuestion':
      return 'Asking you a question'
    default:
      if (tool.startsWith('mcp__ccd_turn__')) return 'Updating the plan'
      if (tool.startsWith('mcp__')) return mcpStep(tool)

      return `Using ${tool}`
  }
}

/** 42s, 3m, 1h 5m. */
export function duration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000))
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m`

  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}

/** "just now", "3m ago". */
export function ago(ms: number): string {
  return ms < 30_000 ? 'just now' : `${duration(ms)} ago`
}
