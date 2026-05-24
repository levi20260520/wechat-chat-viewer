import { join } from 'path'
import { existsSync } from 'fs'

/**
 * Resolve a relative media path from the BytesExtra to an absolute filesystem path.
 * WeChat stores media in the WeChat Files directory under various subdirectories.
 */
export function resolveMediaPath(relativePath: string, dataDir: string): string | null {
  if (!relativePath) return null

  // If it's already an absolute path, return it
  if (/^[A-Za-z]:\\/.test(relativePath)) {
    return existsSync(relativePath) ? relativePath : null
  }

  // Try common WeChat media directories
  const candidates = [
    join(dataDir, relativePath),
    join(dataDir, '..', relativePath),
    join(dataDir, 'FileStorage', relativePath),
    join(dataDir, 'MsgAttach', relativePath)
  ]

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }

  // If the path contains known WeChat directory patterns, try to construct it
  if (relativePath.includes('FileStorage')) {
    const match = relativePath.match(/(FileStorage\/.+)/)
    if (match) {
      const path = join(dataDir, '..', match[1])
      if (existsSync(path)) return path
    }
  }

  return null
}
