/** Where one agent run stands. */
export type RunStatus = 'working' | 'done' | 'failed' | 'stopped'

/** One time a team member was asked to do a job. */
export type Run = {
  agentId: string
  /** The agent type it was started as, e.g. `dev-team:qa-engineer`. */
  type: string
  /** The few-word task the Engineering Manager gave it. */
  task: string
  status: RunStatus
  startedAt: number
  endedAt?: number
  /** The latest step, in plain words ("Reading spec.md"). */
  activity?: string
  steps: number
  /** The model it runs on, as the engine resolved it. */
  model?: string
  /** For a fresh-eyes reviewer: the one lens it was briefed with. */
  lens?: string
  /** For a fresh-eyes reviewer: whether it reviews the build (step 7), not the spec (step 3). */
  isBuildReview?: boolean
}

/** One line of the activity feed. */
export type FeedItem = {
  at: number
  text: string
  tone: 'start' | 'done' | 'fail' | 'info'
}

/** The main conversation: the Engineering Manager. */
export type Lead = {
  status: 'busy' | 'waiting' | 'idle'
  waitingFor?: string
  activity?: string
}

declare module 'claude-code' {
  interface PluginState {
    'dev-team': {
      runs: Shaped<Run[]>
      feed: Shaped<FeedItem[]>
      lead: Shaped<Lead>
      now: number
      /** The session's estimated cost in US dollars; null while unknown. */
      cost: number | null
      /** The feature slug of the run in progress (its folder under docs/team/). */
      activeRun: string | null
      /** That run's mode, as its log says (`pro-lite`); null while unknown. */
      mode: string | null
    }
  }
}
