// Cross-platform helper for electron-builder with China-friendly mirrors.
// Uses npmmirror.com for Electron and electron-builder binaries.
import { spawn } from 'child_process'

process.env.ELECTRON_MIRROR = 'https://npmmirror.com/mirrors/electron/'
process.env.ELECTRON_BUILDER_BINARIES_MIRROR = 'https://npmmirror.com/mirrors/electron-builder-binaries/'
process.env.NODE_OPTIONS = '--max-old-space-size=8192'

const cmd = ['npx', 'electron-builder', ...process.argv.slice(2)].join(' ')
const child = spawn(cmd, {
  stdio: 'inherit',
  shell: true,
  env: process.env
})

child.on('exit', (code) => process.exit(code || 0))
