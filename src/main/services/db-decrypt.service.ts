import { openDecryptedDb, findDatabaseFiles, closeAllConnections, type DbConnectionCache } from '../database/connection'

export interface DecryptResult { decrypted: string[]; failed: string[] }

// Cache of open decrypted database connections
let dbCache: DbConnectionCache = {}

export function getDecryptedDb(dbPath: string): ReturnType<typeof openDecryptedDb> | null {
  return dbCache[dbPath] || null
}

export function decryptDatabases(dataDir: string, keyHex: string): DecryptResult {
  const dbFiles = findDatabaseFiles(dataDir)
  const decrypted: string[] = []
  const failed: string[] = []

  // Close any previously open connections
  closeAllConnections(dbCache)
  dbCache = {}

  for (const dbPath of dbFiles) {
    try {
      const db = openDecryptedDb(dbPath, keyHex)
      dbCache[dbPath] = db
      decrypted.push(dbPath)
    } catch {
      // Some .db files may use different encryption or be corrupted
      // This is normal - some auxiliary DBs may not be encrypted
      failed.push(dbPath)
    }
  }

  return { decrypted, failed }
}

export function getDecryptStatus(): boolean {
  return Object.keys(dbCache).length > 0
}

export function closeAllDecryptedDbs(): void {
  closeAllConnections(dbCache)
  dbCache = {}
}
