import { spawnSync } from 'child_process'

const command = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const result = spawnSync(command, ['run', 'self-check'], { stdio: 'inherit', shell: false })
process.exitCode = result.status ?? 1
