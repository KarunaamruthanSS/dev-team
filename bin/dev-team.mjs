#!/usr/bin/env node
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  buildAdapterFiles,
  loadCore,
  SUPPORTED_IDES,
  writeFilesMap,
} from '../scripts/adapters.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PLUGIN_ROOT = path.resolve(__dirname, '..')

const BUNDLE_DIRS = {
  antigravity: 'bundles/antigravity',
  opencode: 'bundles/opencode',
  cursor: 'bundles/cursor',
  vscode: 'bundles/vscode-copilot',
  windsurf: 'bundles/windsurf',
  roo: 'bundles/roo-code',
  cline: 'bundles/cline',
  devin: 'bundles/devin',
}

const IDE_ALIASES = {
  claude: 'claude',
  'claude-code': 'claude',
  antigravity: 'antigravity',
  agy: 'antigravity',
  opencode: 'opencode',
  'open-code': 'opencode',
  cursor: 'cursor',
  vscode: 'vscode',
  'vscode-copilot': 'vscode',
  copilot: 'vscode',
  windsurf: 'windsurf',
  roo: 'roo',
  'roo-code': 'roo',
  cline: 'cline',
  devin: 'devin',
}

function parseArgs(argv) {
  const args = { _: [] }
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]
    if (token === '--ide' || token === '-i') {
      args.ide = argv[++i]
    } else if (token.startsWith('--ide=')) {
      args.ide = token.slice('--ide='.length)
    } else if (token === '--target' || token === '-t') {
      args.target = argv[++i]
    } else if (token.startsWith('--target=')) {
      args.target = token.slice('--target='.length)
    } else if (token === '--os') {
      args.os = argv[++i]
    } else if (token.startsWith('--os=')) {
      args.os = token.slice('--os='.length)
    } else if (token === '--global' || token === '-g') {
      args.global = true
    } else if (token === '--help' || token === '-h') {
      args.help = true
    } else {
      args._.push(token)
    }
  }
  return args
}

function printHelp() {
  console.log(`Dev Team Multi-IDE Builder & Installer

Usage:
  dev-team build                         Compile core/ into Claude root + bundles/<ide>/
  dev-team init --ide <ide|all> [opts]   Install Dev Team into a project or global IDE config
  dev-team list                          List supported IDEs and output paths

Supported --ide values:
  claude, antigravity, opencode, cursor, vscode (or copilot), windsurf, roo, cline, devin, all

Options:
  --target, -t <dir>   Target project directory (default: current working directory)
  --global, -g         Install globally where supported (Antigravity ~/.gemini/config/plugins/dev-team,
                       OpenCode ~/.config/opencode, Devin ~/.config/devin or %APPDATA%\\devin)
  --os <mode>          MCP command format: posix (default npx) or windows-cmd (cmd /c npx)
  --help, -h           Show this message
`)
}

function resolveIdeList(raw) {
  if (!raw) throw new Error('Missing --ide <name|all>. Run `dev-team --help` for options.')
  if (raw === 'all') return [...SUPPORTED_IDES]
  return raw.split(',').map(part => {
    const key = IDE_ALIASES[part.trim().toLowerCase()]
    if (!key) {
      throw new Error(`Unknown IDE "${part}". Supported: ${SUPPORTED_IDES.join(', ')}, all`)
    }
    return key
  })
}

function runBuild(osMode = 'posix') {
  const core = loadCore(PLUGIN_ROOT)

  // 1. Sync root Claude Code plugin files so repo works natively as a Claude Code plugin
  const claudeFiles = buildAdapterFiles('claude', core, { osMode })
  writeFilesMap(PLUGIN_ROOT, claudeFiles, { mergeConfigs: false })

  // 2. Clean and emit pre-built bundles/<ide>/ for every non-Claude IDE
  const bundlesRoot = path.join(PLUGIN_ROOT, 'bundles')
  fs.rmSync(bundlesRoot, { recursive: true, force: true })

  const summary = [{ ide: 'claude (root)', count: claudeFiles.size }]
  for (const [ide, relDir] of Object.entries(BUNDLE_DIRS)) {
    const outDir = path.join(PLUGIN_ROOT, ...relDir.split('/'))
      const files = buildAdapterFiles(ide, core, {
      osMode,
      scope: ide === 'antigravity' ? 'plugin' : 'workspace',
      enableMcp: false,
    })
    writeFilesMap(outDir, files, { mergeConfigs: false })
    summary.push({ ide: `${ide} (${relDir})`, count: files.size })
  }

  for (const row of summary) {
    console.log(`✓ Built ${row.ide}: ${row.count} files`)
  }
}

function runInstall(args) {
  const core = loadCore(PLUGIN_ROOT)
  const ides = resolveIdeList(args.ide)
  const osMode = args.os ?? 'posix'
  const cwdTarget = path.resolve(args.target ?? process.cwd())

  for (const ide of ides) {
    let targetDir = cwdTarget
    let scope = 'workspace'

    if (args.global) {
      if (ide === 'antigravity') {
        targetDir = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'dev-team')
        scope = 'plugin'
      } else if (ide === 'opencode') {
        targetDir = path.join(os.homedir(), '.config', 'opencode')
        scope = 'global'
      } else if (ide === 'devin') {
        targetDir =
          process.platform === 'win32'
            ? path.join(process.env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming'), 'devin')
            : path.join(os.homedir(), '.config', 'devin')
        scope = 'global'
      } else {
        console.warn(`! --global is not supported for ${ide}; installing to workspace ${cwdTarget}`)
      }
    }

    let files = buildAdapterFiles(ide, core, { osMode, scope })

    // When installing Claude files into an ordinary workspace (not a plugin dir), place them under .claude/
    if (ide === 'claude') {
      const remapped = new Map()
      for (const [rel, content] of files.entries()) {
        remapped.set(rel === '.mcp.json' ? '.mcp.json' : `.claude/${rel}`, content)
      }
      files = remapped
    }

    const written = writeFilesMap(targetDir, files, { mergeConfigs: true })
    console.log(`✓ Installed ${ide} (${written.length} files) → ${targetDir}`)
  }
}

function runList() {
  console.log('Supported IDEs:')
  console.log('  claude       → Root Claude Code plugin (.claude-plugin/, agents/, commands/, skills/, hooks/) or workspace .claude/')
  console.log('  antigravity  → Global plugin (~/.gemini/config/plugins/dev-team) or workspace .agents/ (bundles/antigravity)')
  console.log('  opencode     → .opencode/{agents,commands,skills} + opencode.json (bundles/opencode)')
  console.log('  cursor       → .cursor/{agents,commands,skills,rules,mcp.json} (bundles/cursor)')
  console.log('  vscode       → .github/{agents,prompts,skills} + .vscode/mcp.json (bundles/vscode-copilot)')
  console.log('  windsurf     → .windsurf/{workflows,roles,skills,rules} (bundles/windsurf)')
  console.log('  roo          → .roomodes + .roo/{rules-dev-team-manager,skills,mcp.json} (bundles/roo-code)')
  console.log('  cline        → .clinerules/{workflows,roles,skills} (bundles/cline)')
  console.log('  devin        → AGENTS.md + .devin/{roles,skills} or ~/.config/devin (bundles/devin)')
}

try {
  const args = parseArgs(process.argv.slice(2))
  const cmd = args._[0]

  if (args.help || !cmd) {
    printHelp()
    process.exit(0)
  }

  if (cmd === 'build') {
    runBuild(args.os ?? 'posix')
  } else if (cmd === 'init' || cmd === 'install') {
    runInstall(args)
  } else if (cmd === 'list') {
    runList()
  } else {
    throw new Error(`Unknown command "${cmd}". Expected: build, init, install, list`)
  }
} catch (err) {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`)
  process.exit(1)
}
