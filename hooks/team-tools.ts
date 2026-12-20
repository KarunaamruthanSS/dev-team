// The dev team's shared tool list (team-tools.json at the plugin root).

export type TeamTools = { enabled: boolean; tools: string[] }

/** Whether an agent type belongs to the dev team. */
export function isTeamAgent(subagentType: string | undefined): boolean {
  return subagentType !== undefined && subagentType.startsWith('dev-team:')
}

/** Reads the list from its JSON text; null when it is off or unreadable. */
export function parseTeamTools(text: string): TeamTools | null {
  try {
    const data = JSON.parse(text) as Partial<TeamTools>
    if (data.enabled !== true || !Array.isArray(data.tools)) return null
    const tools = data.tools.filter((name): name is string => typeof name === 'string' && name !== '')

    return tools.length === 0 ? null : { enabled: true, tools }
  } catch {
    return null
  }
}

const escape = (text: string): string => text.replace(/[.+?^${}()|[\]\\]/g, '\\$&')

/** Whether a tool name is on the list (`*` matches any run of characters). */
export function isListed(list: TeamTools, tool: string): boolean {
  return list.tools.some(pattern =>
    pattern.includes('*')
      ? new RegExp(`^${pattern.split('*').map(escape).join('.*')}$`).test(tool)
      : pattern === tool,
  )
}
