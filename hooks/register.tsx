import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { FeedItem, Lead, Run, RunStatus } from '../types'
import {
  ago,
  BOARD_ROLE,
  BOARD_STEP,
  classify,
  describeStep,
  duration,
  LEAD,
  lensOf,
  MEMBERS,
  modeOf,
  SKIPPED,
  STEPS,
  whoDid,
} from './roster'
import type { TeamTools } from './team-tools'
import { isListed, isTeamAgent, parseTeamTools } from './team-tools'

const PANE = 'dev-team'
const TITLE = 'Dev Team'
/** The review of the build: the Code Reviewer's step. */
const REVIEW_STEP = 7

// The shared tool list, read from team-tools.json and kept for 10 seconds, so
// an agent's start (one question per tool) reads the file once and an edit to
// the file applies to the next agent.
let toolsCache: { at: number; list: TeamTools | null } | undefined

async function teamTools($: EngineInterface): Promise<TeamTools | null> {
  const at = await $.clock.now()
  if (toolsCache !== undefined && at - toolsCache.at < 10_000) return toolsCache.list
  let list: TeamTools | null = null
  try {
    list = parseTeamTools(await $.fs.read(`${$.plugin.root}/team-tools.json`))
  } catch {
    list = null
  }
  toolsCache = { at, list }

  return list
}

// Change a tag when that value's fields change: it declines what an earlier
// version stored, which outlives a reload.
const runs = atom({ plugin: 'dev-team', key: 'runs' } as const, [], { shape: 'runs-2' })
const feed = atom({ plugin: 'dev-team', key: 'feed' } as const, [], { shape: 'feed-1' })
const lead = atom({ plugin: 'dev-team', key: 'lead' } as const, { status: 'idle' }, { shape: 'lead-1' })
const now = atom({ plugin: 'dev-team', key: 'now' } as const, 0)
const cost = atom({ plugin: 'dev-team', key: 'cost' } as const, null)
const activeRun = atom({ plugin: 'dev-team', key: 'activeRun' } as const, null)
const mode = atom({ plugin: 'dev-team', key: 'mode' } as const, null)

/** A write into docs/team/<slug>/... names the run in progress. */
const RUN_FOLDER = /docs[\\/]team[\\/]([a-z0-9][a-z0-9-]*)[\\/]/i

/** What a compaction of the main conversation must keep while a run is on. */
function leadKeep(slug: string): string {
  return [
    `This session is running the Dev Team pipeline for the feature "${slug}".`,
    'In the summary, keep: the feature slug; that its run log is',
    `docs/team/${slug}/STATUS.md; the mode; the step reached and the next step;`,
    'every decision the person made; open items; and the paths of the team files.',
    "Drop agents' full reports, file contents and command output: they are in the files.",
    `After this compaction, re-read docs/team/${slug}/STATUS.md before continuing.`,
  ].join(' ')
}

const AGENT_KEEP = [
  'This is a Dev Team agent. In the summary, keep: the brief (files to read,',
  'the file to write, its length limit, the mode), what is done, what remains,',
  'and the paths changed. Drop file contents and command output.',
].join(' ')

type $ = EngineInterface

async function log($: $, text: string, tone: FeedItem['tone']): Promise<void> {
  const at = await $.clock.now()
  await update($, feed, list => [...list, { at, text, tone }].slice(-40))
}

async function finish($: $, agentId: string, status: RunStatus): Promise<void> {
  const at = await $.clock.now()
  let ended: Run | undefined

  await update($, runs, list =>
    list.map(run => {
      if (run.agentId !== agentId || run.status !== 'working') return run
      ended = { ...run, status, endedAt: at, activity: undefined }

      return ended
    }),
  )

  if (ended === undefined) return

  const member = whoDid(ended)
  const took = duration(at - ended.startedAt)
  const words: Record<RunStatus, [string, FeedItem['tone']]> = {
    done: [`finished “${ended.task}” in ${took}`, 'done'],
    failed: [`ran into a problem on “${ended.task}”`, 'fail'],
    stopped: [`was stopped on “${ended.task}”`, 'fail'],
    working: ['', 'info'],
  }
  const [what, tone] = words[status]
  await log($, `${member.icon} ${member.title} ${what}`, tone)
}

/** Catches runs whose end the report hook did not hear (stopped from outside). */
async function sync($: $): Promise<void> {
  const at = await $.clock.now()
  await update($, now, () => at)
  const usd = (await $.session.usage()).cost?.usd
  if (usd !== undefined) await update($, cost, () => usd)
  const working = (await read($, runs)).filter(run => run.status === 'working')
  if (working.length === 0) return

  const agents = await $.agent.list()
  for (const run of working) {
    const info = agents.find(one => one.id === run.agentId)
    if (info === undefined) continue
    if (info.status === 'completed') await finish($, run.agentId, 'done')
    if (info.status === 'failed') await finish($, run.agentId, 'failed')
    if (info.status === 'killed') await finish($, run.agentId, 'stopped')
  }
}

const WAITING: Record<string, string> = {
  'permission prompt': 'Needs your approval',
  'input needed': 'Waiting for your answer',
  'dialog open': 'Waiting for you to close a dialog',
  'goal proposal': 'Waiting for you to accept a goal',
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'dev-team',
      description: 'Show the Dev Team dashboard: who is working, and on what',
    })
    void $.ui.open({ id: PANE, title: TITLE })
    const at = await $.clock.now()
    await update($, now, () => at)
    $.clock.every(15_000, () => {
      void sync($).catch(() => undefined)
    })

    return next(e)
  })

  on('command.run', { command: 'dev-team' }, async $ => {
    await $.ui.open({ id: PANE, title: TITLE })

    return { text: 'The Dev Team dashboard is open.' }
  })

  // A team member starts a job.
  on('agent.spawn', async ($, e, next) => {
    const answer = await next(e)
    const { agentId, model } = answer as { agentId?: string; model?: string }

    if (agentId !== undefined) {
      const at = await $.clock.now()
      const isReviewer = classify(e.subagentType).kind === 'board'
      // A review after the engineer's latest job is of the build; one after the
      // Product Manager's is of the spec.
      const latest = (await read($, runs))
        .map(one => classify(one.type).member.key)
        .filter(key => key === 'product-manager' || key === 'software-engineer')
        .pop()
      const run: Run = {
        agentId,
        type: e.subagentType,
        task: e.description || 'A task',
        status: 'working',
        startedAt: at,
        steps: 0,
        model,
        lens: isReviewer ? lensOf(e.prompt, e.description) : undefined,
        isBuildReview: isReviewer ? latest === 'software-engineer' : undefined,
      }
      await update($, runs, list => [...list.filter(one => one.agentId !== agentId), run].slice(-60))
      await update($, now, () => at)
      const member = whoDid(run)
      await log($, `${member.icon} ${member.title} started “${run.task}”`, 'start')
    }

    return answer
  }).catch(($, e, next) => next(e))

  // Every step anyone takes, said in plain words.
  on('tool.call', async ($, e, next) => {
    const args = e as unknown as Record<string, unknown>
    const step = describeStep(String(e.tool), args)
    const agentId = e.agentId
    const path = typeof args.file_path === 'string' ? args.file_path : ''
    const slug = (e.tool === 'Write' || e.tool === 'Edit') ? RUN_FOLDER.exec(path)?.[1] : undefined
    if (slug !== undefined) {
      const isNewRun = (await read($, activeRun)) !== slug
      const stated = /[\\/](STATUS|00-brief)\.md$/.test(path)
        ? modeOf(String(args.content ?? args.new_string ?? ''))
        : undefined
      await update($, activeRun, () => slug)
      if (stated !== undefined || isNewRun) await update($, mode, () => stated ?? null)
    }

    if (agentId === undefined) {
      await update($, lead, boss => ({ ...boss, activity: step }))
    } else {
      await update($, runs, list =>
        list.map(run =>
          run.agentId === agentId && run.status === 'working'
            ? { ...run, activity: step, steps: run.steps + 1 }
            : run,
        ),
      )
    }

    return next(e)
  }).catch(($, e, next) => next(e))

  // A team member hands back their work.
  on('agent.report', async ($, e, next) => {
    const answer = await next(e)
    const status: RunStatus =
      e.status === 'completed' ? 'done' : e.status === 'failed' ? 'failed' : 'stopped'
    await finish($, e.agentId, status)

    return answer
  }).catch(($, e, next) => next(e))

  // Dev team agents are offered only the team's shared tools. Anything else
  // (the list off, missing or unreadable, another agent, the main
  // conversation) is offered as usual: a broken list never breaks a run.
  on('tool.offer', async ($, e, next) => {
    if (!isTeamAgent(e.subagentType)) return next(e)
    const list = await teamTools($)
    if (list === null || isListed(list, e.tool)) return next(e)

    return { isOffered: false }
  }).catch(($, e, next) => next(e))

  // Before a long conversation is summarised, say what the summary must keep.
  on('session.compact', async ($, e, next) => {
    let keep: string | undefined

    if (e.agentId === undefined) {
      const slug = await read($, activeRun)
      keep = slug === null ? undefined : leadKeep(slug)
    } else {
      const mine = (await read($, runs)).find(run => run.agentId === e.agentId)
      keep = mine !== undefined && classify(mine.type).kind === 'team' ? AGENT_KEEP : undefined
    }

    if (keep === undefined) return next(e)

    return next({ ...e, instructions: e.instructions ? `${e.instructions}\n\n${keep}` : keep })
  }).catch(($, e, next) => next(e))

  // The Engineering Manager (the main conversation) is busy, waiting on you, or idle.
  on('session.state', async ($, e, next) => {
    await update($, lead, boss => ({
      status: e.status,
      waitingFor: e.waitingFor,
      activity: e.status === 'idle' ? undefined : boss.activity,
    }))

    return next(e)
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Progress, Text } = $.ui.resolve(e)
    const list = await read($, runs)
    const events = await read($, feed)
    const boss = await read($, lead)
    const t = (await read($, now)) || (await $.clock.now())
    const spent = await read($, cost)
    const feature = await read($, activeRun)
    const runMode = await read($, mode)
    const skipped = SKIPPED[runMode ?? ''] ?? []

    const working = list.filter(run => run.status === 'working')
    const done = list.filter(run => run.status === 'done')
    const problems = list.filter(run => run.status === 'failed')

    const runsOf = (kind: 'team' | 'board' | 'helper', key?: string): Run[] =>
      list.filter(run => {
        const who = classify(run.type)

        return who.kind === kind && (key === undefined || who.member.key === key)
      })

    // Pipeline progress: a step counts once someone on it has finished a job.
    const stepsDone = new Set<number>()
    for (const member of MEMBERS) {
      if (member.step !== undefined && runsOf('team', member.key).some(run => run.status === 'done')) {
        stepsDone.add(member.step)
      }
    }
    const reviewed = runsOf('board').filter(run => run.status === 'done')
    if (reviewed.some(run => run.isBuildReview !== true)) stepsDone.add(BOARD_STEP)
    // In pro-lite the Zoom-out check of the build is the whole of step 7.
    if (runMode === 'pro-lite' && reviewed.some(run => run.isBuildReview === true)) stepsDone.add(REVIEW_STEP)
    const stepsTotal = STEPS - skipped.filter(step => !stepsDone.has(step)).length

    const chip = (mine: Run[]): { label: string; color: string; isDim?: boolean } => {
      const busy = mine.filter(run => run.status === 'working')
      if (busy.length > 1) return { label: `● ${busy.length} jobs running`, color: 'suggestion' }
      const first = busy[0]
      if (first !== undefined) return { label: `● Working · ${duration(t - first.startedAt)}`, color: 'suggestion' }
      const last = mine[mine.length - 1]
      if (last === undefined) return { label: 'Not started', color: 'inactive', isDim: true }
      if (last.status === 'done') return { label: `✓ Done ${ago(t - (last.endedAt ?? t))}`, color: 'success' }
      if (last.status === 'failed') return { label: '✗ Needs attention', color: 'error' }

      return { label: '■ Stopped', color: 'warning' }
    }

    const watch = (run: Run) => (
      <Button
        key={`watch-${run.agentId}`}
        label="Watch"
        onPress={async () => {
          await $.ui.view({ agentId: run.agentId })
        }}
      />
    )

    const jobLines = (mine: Run[]) => {
      const busy = mine.filter(run => run.status === 'working')
      const last = mine[mine.length - 1]

      if (busy.length > 0) {
        return busy.map(run => (
          <Box key={`job-${run.agentId}`} justifyContent="space-between" gap="sm">
            <Box flexDirection="column" flexShrink={1}>
              <Text>{`Task: ${run.task}`}</Text>
              <Text color="suggestion">{`→ ${run.activity ?? 'Getting started'}`}</Text>
              {run.model !== undefined && <Text dimColor>{`Model: ${run.model}`}</Text>}
            </Box>
            {watch(run)}
          </Box>
        ))
      }

      if (last === undefined) return []

      const took = last.endedAt === undefined ? '' : ` · took ${duration(last.endedAt - last.startedAt)}`
      const ranOn = last.model === undefined ? '' : ` · ${last.model}`

      return [<Text dimColor>{`Last job: ${last.task}${took}${ranOn}`}</Text>]
    }

    const isLeftOut = (step?: number): boolean =>
      step !== undefined && (skipped.includes(step) || (runMode === 'pro-lite' && step === REVIEW_STEP))

    const card = (key: string, icon: string, title: string, role: string, mine: Run[], step?: number) => {
      const status =
        mine.length === 0 && isLeftOut(step)
          ? { label: `Not used in ${runMode}`, color: 'inactive', isDim: true }
          : chip(mine)
      const isBusy = mine.some(run => run.status === 'working')

      return (
        <Box
          key={key}
          flexDirection="column"
          borderStyle="round"
          borderColor={isBusy ? 'suggestion' : 'subtle'}
          paddingX="sm"
          paddingY="xs"
        >
          <Box justifyContent="space-between" gap="sm">
            <Text weight="semibold">{`${icon} ${title}`}</Text>
            <Text color={status.color} dimColor={status.isDim}>
              {status.label}
            </Text>
          </Box>
          <Text dimColor>{step === undefined ? role : `Step ${step} · ${role}`}</Text>
          {jobLines(mine)}
        </Box>
      )
    }

    // The Engineering Manager: the main conversation.
    const bossLine =
      boss.status === 'waiting'
        ? { label: '⏳ Waiting for you', color: 'warning', text: WAITING[boss.waitingFor ?? ''] ?? 'Waiting for you' }
        : boss.status === 'busy'
          ? { label: '● Working', color: 'suggestion', text: `→ ${boss.activity ?? 'Thinking'}` }
          : { label: 'Ready', color: 'success', text: 'Ready for your next request.' }

    const boardRuns = runsOf('board')
    const boardReviewers = [...new Map(boardRuns.map(run => [whoDid(run).key, whoDid(run)])).values()]
    const helperRuns = runsOf('helper').slice(-5)

    const summary =
      list.length === 0
        ? 'Nobody has started yet.'
        : [
            `${working.length} working now`,
            `${done.length} ${done.length === 1 ? 'job' : 'jobs'} done`,
            problems.length > 0 ? `${problems.length} need attention` : '',
          ]
            .filter(Boolean)
            .join(' · ')

    const toneColor: Record<FeedItem['tone'], string> = {
      start: 'suggestion',
      done: 'success',
      fail: 'error',
      info: 'inactive',
    }

    return (
      <Box flexDirection="column" gap="sm" paddingX="xs">
        <Box flexDirection="column">
          <Text size="heading" weight="semibold">
            Dev Team
          </Text>
          {feature !== null && <Text>{`Feature: ${feature} · ${runMode === null ? '' : `${runMode} mode · `}log in docs/team/${feature}/STATUS.md`}</Text>}
          <Text dimColor>{summary}</Text>
          {spent !== null && (
            <Text dimColor>{`Session cost so far: about $${spent.toFixed(2)} (an estimate; your bill is the final word)`}</Text>
          )}
        </Box>
        <Progress
          label="Pipeline"
          value={stepsDone.size}
          max={stepsTotal}
          valueText={`${stepsDone.size} of ${stepsTotal} steps done`}
        />
        <Box flexDirection="column" gap="sm" overflowY="scroll">
          {list.length === 0 && (
            <Text dimColor>
              To put the team to work, type /dev-team:build-feature followed by your idea.
            </Text>
          )}
          <Box
            key="lead"
            flexDirection="column"
            borderStyle="round"
            borderColor={boss.status === 'waiting' ? 'warning' : boss.status === 'busy' ? 'suggestion' : 'subtle'}
            paddingX="sm"
            paddingY="xs"
          >
            <Box justifyContent="space-between" gap="sm">
              <Text weight="semibold">{`${LEAD.icon} ${LEAD.title}`}</Text>
              <Text color={bossLine.color}>{bossLine.label}</Text>
            </Box>
            <Text dimColor>{LEAD.role}</Text>
            <Text color={boss.status === 'busy' ? 'suggestion' : undefined}>{bossLine.text}</Text>
          </Box>

          {MEMBERS.filter(member => member.step !== undefined && member.step < BOARD_STEP).map(member =>
            card(`m-${member.key}`, member.icon, member.title, member.role, runsOf('team', member.key), member.step),
          )}

          <Box
            key="board"
            flexDirection="column"
            borderStyle="round"
            borderColor={boardRuns.some(run => run.status === 'working') ? 'suggestion' : 'subtle'}
            paddingX="sm"
            paddingY="xs"
          >
            <Box justifyContent="space-between" gap="sm">
              <Text weight="semibold">🐟 Goldfish Review Board</Text>
              <Text color={chip(boardRuns).color} dimColor={chip(boardRuns).isDim}>
                {chip(boardRuns).label}
              </Text>
            </Box>
            <Text dimColor>{`Step ${BOARD_STEP} and step 7 · ${BOARD_ROLE}`}</Text>
            {boardReviewers.map(member => {
              const mine = boardRuns.filter(run => whoDid(run).key === member.key)
              const status = chip(mine)
              const busy = mine.find(run => run.status === 'working')

              return (
                <Box key={`b-${member.key}`} justifyContent="space-between" gap="sm">
                  <Box flexDirection="column" flexShrink={1}>
                    <Text>{`${member.icon} ${member.title}`}</Text>
                    <Text dimColor>{busy?.activity ? `→ ${busy.activity}` : member.role}</Text>
                  </Box>
                  <Box gap="sm" alignItems="center">
                    <Text color={status.color}>{status.label}</Text>
                    {busy !== undefined && watch(busy)}
                  </Box>
                </Box>
              )
            })}
          </Box>

          {MEMBERS.filter(member => member.step !== undefined && member.step > BOARD_STEP).map(member =>
            card(`m-${member.key}`, member.icon, member.title, member.role, runsOf('team', member.key), member.step),
          )}

          {helperRuns.length > 0 && (
            <Box key="helpers" flexDirection="column" gap="xs">
              <Text weight="semibold">Helpers called in</Text>
              {helperRuns.map(run => {
                const { member } = classify(run.type)
                const status = chip([run])

                return (
                  <Box key={`h-${run.agentId}`} justifyContent="space-between" gap="sm">
                    <Text>{`${member.icon} ${member.title}: ${run.task}`}</Text>
                    <Text color={status.color}>{status.label}</Text>
                  </Box>
                )
              })}
            </Box>
          )}

          <Box key="feed" flexDirection="column" gap="xs">
            <Text weight="semibold">Recent activity</Text>
            {events.length === 0 && <Text dimColor>Nothing yet.</Text>}
            {events
              .slice(-8)
              .reverse()
              .map(item => (
                <Text color={toneColor[item.tone]}>{`${ago(t - item.at)} · ${item.text}`}</Text>
              ))}
          </Box>

          {list.length > 0 && (
            <Box justifyContent="flex-end">
              <Button
                key="clear"
                label="Clear the board"
                onPress={async () => {
                  await update($, runs, () => [])
                  await update($, feed, () => [])
                  await update($, activeRun, () => null)
                  await update($, mode, () => null)
                }}
              />
            </Box>
          )}
        </Box>
      </Box>
    )
  })
}
