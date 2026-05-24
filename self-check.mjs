import { existsSync, mkdirSync, writeFileSync } from 'fs'
import { execSync } from 'child_process'
import { dirname, resolve } from 'path'

const logFile = resolve('./logs/self-check.log')
mkdirSync(dirname(logFile), { recursive: true })

let hasError = false
function log(message) {
  const line = `[${new Date().toISOString()}] ${message}`
  console.log(line)
  writeFileSync(logFile, line + '\n', { flag: 'a' })
}
function checkFile(label, path) {
  const ok = existsSync(resolve(path))
  log(`${ok ? '✅' : '❌'} ${label}: ${path}`)
  if (!ok) hasError = true
}
function run(label, command) {
  log(`--- ${label}: ${command}`)
  try {
    const output = execSync(command, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    if (output.trim()) log(output.trim())
    log(`✅ ${label} passed`)
  } catch (error) {
    hasError = true
    const msg = [error.stdout, error.stderr, error.message].filter(Boolean).join('\n')
    log(`❌ ${label} failed\n${msg}`)
  }
}

log('=== myToke self-check start ===')
log(`Node.js: ${process.version}`)
const major = Number(process.version.replace(/^v/, '').split('.')[0])
if (major < 22) log('⚠️ 建议使用 Node.js 22.12.0 或更高版本，当前依赖里有包要求 Node >=22.12.0。')

checkFile('package.json', './package.json')
checkFile('electron.vite.config.ts', './electron.vite.config.ts')
checkFile('main source', './src/main/index.ts')
checkFile('preload source', './src/preload/index.ts')
checkFile('renderer html', './src/renderer/index.html')
checkFile('tailwind config', './tailwind.config.ts')

run('Electron version', 'npx electron -v')
run('TypeScript', 'npx tsc --noEmit')

checkFile('built main output', './dist-electron/main/index.js')
checkFile('built preload output', './dist-electron/preload/index.js')
checkFile('built renderer output', './dist/index.html')

log(`=== myToke self-check ${hasError ? 'finished with errors' : 'passed'} ===`)
log(`Log saved to ${logFile}`)
process.exitCode = hasError ? 1 : 0
