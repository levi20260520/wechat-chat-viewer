import Database from 'better-sqlite3-multiple-ciphers'
import { join, basename } from 'path'
import { existsSync, readdirSync } from 'fs'
import { decryptDatabases, getTempDir } from './decrypt'

export function openDecryptedDb(dbPath: string, keyHex: string): Database.Database {
  // Decrypt the file to temp, then open as plain SQLite
  const result = decryptDatabases([dbPath], keyHex)
  if (result.decrypted.length === 0) {
    throw new Error(`Failed to decrypt ${basename(dbPath)}`)
  }
  return new Database(result.decrypted[0], { readonly: true })
}

export function findDatabaseFiles(dataDir: string): string[] {
  const candidates = [join(dataDir, 'db_storage'), join(dataDir, 'Msg')]
  for (const dir of candidates) {
    if (!existsSync(dir)) continue
    return readdirSync(dir)
      .filter((f: string) => f.endsWith('.db'))
      .map((f: string) => join(dir, f))
  }
  return []
}

export function decryptMultiple(dbPaths: string[], keyHex: string): string[] {
  const result = decryptDatabases(dbPaths, keyHex)
  return result.decrypted
}

export interface DbConnectionCache {
  [dbPath: string]: Database.Database
}

export function closeAllConnections(cache: DbConnectionCache): void {
  for (const path of Object.keys(cache)) {
    try {
      cache[path].close()
    } catch {
      // ignore close errors
    }
  }
}
