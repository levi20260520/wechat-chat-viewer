// Cross-platform helper: unsets ELECTRON_RUN_AS_NODE and spawns a command.
// VSCode sets ELECTRON_RUN_AS_NODE=1 which breaks Electron's built-in module system.
import { spawn } from 'child_process'

delete process.env.ELECTRON_RUN_AS_NODE

const cmd = process.argv.slice(2).join(' ')
if (!cmd) {
  console.error('Usage: node run-electron.mjs <command> [args...]')
  process.exit(1)
}

const child = spawn(cmd, {
  stdio: 'inherit',
  shell: true,
  env: process.env
})

child.on('exit', (code) => process.exit(code || 0))
