import { ipcMain, BrowserWindow, dialog, shell } from 'electron'
import { IPC_CHANNELS } from '../../shared/constants/ipc-channels'
import {
  decryptDatabases,
  getDecryptStatus,
  closeAllDecryptedDbs,
  getDecryptedDb
} from '../services/db-decrypt.service'
import { getMessages, searchMessages, clearSessionGroupCache } from '../services/message-query.service'
import { getSessions, getContacts } from '../services/contact-query.service'
import { exportChatToFile, cancelExportJob } from '../services/export.service'
import { resolveMediaPath } from '../services/media-resolver.service'
import { parseMediaPaths } from '../../shared/utils/message-parser'
import { queryMessageOffset, querySessionStats, queryDateOffset, queryMediaMessages, queryMediaCount } from '../database/msg-repository'

// Reference to the main message database and contact database
// v4: MSG.db contains both messages and contacts; v3: ChatMsg.db + MicroMsg.db
let msgDb: ReturnType<typeof getDecryptedDb> = null
let contactDb: ReturnType<typeof getDecryptedDb> = null
let currentDataDir = ''

function findDbPath(paths: string[], patterns: string[], exclude: string[] = []): string | undefined {
  return paths.find((p) => {
    const name = p.toLowerCase()
    const matches = patterns.some((pat) => name.includes(pat))
    const excluded = exclude.some((pat) => name.includes(pat))
    return matches && !excluded
  })
}

export function registerIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.DECRYPT_MANUAL, async (_event, { dataDir, key }) => {
    currentDataDir = dataDir
    clearSessionGroupCache()
    const result = decryptDatabases(dataDir, key)
    msgDb = getDecryptedDb(
      findDbPath(result.decrypted, ['msg', 'chatmsg'], ['media']) || ''
    )
    contactDb = getDecryptedDb(
      findDbPath(result.decrypted, ['micromsg'], []) || ''
    )
    if (!contactDb) contactDb = msgDb
    return result
  })

  ipcMain.handle(IPC_CHANNELS.GET_DECRYPT_STATUS, async () => {
    return getDecryptStatus() ? 'ready' : 'idle'
  })

  // ── Contacts & Sessions ──
  ipcMain.handle(IPC_CHANNELS.GET_SESSIONS, async () => {
    if (!contactDb) return []
    return getSessions(contactDb, msgDb ?? undefined)
  })

  ipcMain.handle(IPC_CHANNELS.GET_CONTACTS, async () => {
    if (!contactDb) return []
    return getContacts(contactDb)
  })

  ipcMain.handle(IPC_CHANNELS.GET_CONTACT_DETAIL, async (_event, { userName, talkerId }: { userName: string; talkerId?: number }) => {
    if (!contactDb) return null

    const isGroup = userName.endsWith('@chatroom')

    // Query contact info
    let contact: { Alias: string | null; NickName: string | null; Remark: string | null; Type: number } | null = null
    try {
      const stmt = contactDb.prepare('SELECT Alias, NickName, Remark, Type FROM Contact WHERE UserName = ?')
      contact = stmt.get(userName) as any
    } catch {
      // ignore
    }

    let memberCount: number | undefined
    let ownerId: string | undefined
    let notice: string | null | undefined
    let ownMessageCount: number | undefined

    if (isGroup) {
      try {
        const chatRoom = contactDb.prepare('SELECT * FROM ChatRoom WHERE ChatRoomId = ?').get(userName) as any
        if (chatRoom?.MemberList) {
          memberCount = chatRoom.MemberList.split(';').filter((id: string) => id.length > 0).length
        }
        ownerId = chatRoom?.OwnerId ?? undefined
        notice = chatRoom?.Notice ?? null
      } catch {
        // ignore
      }

      // Query own message count from message DB
      if (msgDb && talkerId) {
        try {
          const ver = (() => {
            try { msgDb!.prepare('SELECT 1 FROM MSG LIMIT 0').run(); return 4 }
            catch { return 3 }
          })()
          if (ver === 4) {
            const row = msgDb!.prepare('SELECT COUNT(*) as c FROM MSG WHERE TalkerId = ? AND IsSender = 1').get(talkerId) as { c: number } | undefined
            ownMessageCount = row?.c ?? 0
          } else {
            const row = msgDb!.prepare('SELECT COUNT(*) as c FROM ChatMsg WHERE TalkerId = ? AND isSender = 1').get(talkerId) as { c: number } | undefined
            ownMessageCount = row?.c ?? 0
          }
        } catch {
          // ignore
        }
      }
    }

    return {
      userName,
      alias: contact?.Alias ?? null,
      nickName: contact?.NickName ?? userName,
      remark: contact?.Remark ?? null,
      type: contact?.Type ?? 0,
      isGroup,
      memberCount,
      ownerId,
      notice,
      ownMessageCount
    }
  })

  // ── Messages ──
  ipcMain.handle(
    IPC_CHANNELS.GET_MESSAGES,
    async (_event, { sessionId, offset, limit }) => {
      if (!msgDb || !contactDb) return { messages: [], total: 0, hasMore: false }
      return getMessages(msgDb, contactDb, sessionId, offset, limit)
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.SEARCH_MESSAGES,
    async (_event, { query, sessionId, messageTypes }) => {
      if (!msgDb || !contactDb) return []
      return searchMessages(msgDb, contactDb, query, sessionId, messageTypes)
    }
  )

  ipcMain.handle(IPC_CHANNELS.GET_MESSAGE_COUNT, async (_event, sessionId) => {
    if (!msgDb) return 0
    const talkerId = parseInt(sessionId, 10)
    if (isNaN(talkerId)) return 0
    try {
      // Try MSG (v4) first, then ChatMsg (v3)
      const stmt = msgDb.prepare('SELECT COUNT(*) as c FROM MSG WHERE TalkerId = ?')
      return (stmt.get(talkerId) as { c: number }).c
    } catch {
      try {
        const stmt = msgDb.prepare('SELECT COUNT(*) as c FROM ChatMsg WHERE TalkerId = ?')
        return (stmt.get(talkerId) as { c: number }).c
      } catch {
        return 0
      }
    }
  })

  ipcMain.handle(IPC_CHANNELS.GET_MESSAGE_OFFSET, async (_event, { sessionId, messageId }) => {
    if (!msgDb) return null
    const talkerId = parseInt(sessionId, 10)
    const localId = parseInt(messageId.replace('local_', ''), 10)
    if (isNaN(talkerId) || isNaN(localId)) return null
    return queryMessageOffset(msgDb, talkerId, localId)
  })

  ipcMain.handle(IPC_CHANNELS.GET_DATE_OFFSET, async (_event, { sessionId, timestamp }) => {
    if (!msgDb) return null
    const talkerId = parseInt(sessionId, 10)
    if (isNaN(talkerId)) return null
    return queryDateOffset(msgDb, talkerId, timestamp)
  })

  ipcMain.handle(IPC_CHANNELS.GET_SESSION_STATS, async (_event, sessionId) => {
    if (!msgDb) return null
    const talkerId = parseInt(sessionId, 10)
    if (isNaN(talkerId)) return null
    return querySessionStats(msgDb, talkerId)
  })

  // ── Media ──
  ipcMain.handle(IPC_CHANNELS.GET_MEDIA_PATH, async (_event, messageId: string) => {
    if (!currentDataDir || !msgDb) return null

    try {
      // Extract local_id from messageId format "local_123"
      const localId = parseInt(messageId.replace('local_', ''), 10)
      if (isNaN(localId)) return null

      // Query BytesExtra from the message
      const ver = (() => {
        try { msgDb!.prepare('SELECT 1 FROM MSG LIMIT 0').run(); return 4 }
        catch { return 3 }
      })()

      let row: { BytesExtra?: Buffer | null; bytesExtra?: Buffer | null } | undefined
      if (ver === 4) {
        row = msgDb!.prepare('SELECT BytesExtra FROM MSG WHERE local_id = ?').get(localId) as any
      } else {
        row = msgDb!.prepare('SELECT bytesExtra FROM ChatMsg WHERE localId = ?').get(localId) as any
      }

      const extraBytes = row?.BytesExtra ?? row?.bytesExtra ?? null
      if (!extraBytes) return null

      // Parse media paths from BytesExtra
      const paths = parseMediaPaths(new Uint8Array(extraBytes.buffer, extraBytes.byteOffset, extraBytes.byteLength))

      for (const relPath of paths) {
        const resolved = resolveMediaPath(relPath, currentDataDir)
        if (resolved) return `local-file://${resolved.replace(/\\/g, '/')}`
      }

      return null
    } catch {
      return null
    }
  })

  // Reveal media file in system file explorer
  ipcMain.handle(IPC_CHANNELS.SHOW_ITEM_IN_FOLDER, async (_event, messageId: string) => {
    if (!currentDataDir || !msgDb) return false
    try {
      const localId = parseInt(messageId.replace('local_', ''), 10)
      if (isNaN(localId)) return false

      const ver = (() => {
        try { msgDb!.prepare('SELECT 1 FROM MSG LIMIT 0').run(); return 4 }
        catch { return 3 }
      })()

      let row: { BytesExtra?: Buffer | null; bytesExtra?: Buffer | null } | undefined
      if (ver === 4) {
        row = msgDb!.prepare('SELECT BytesExtra FROM MSG WHERE local_id = ?').get(localId) as any
      } else {
        row = msgDb!.prepare('SELECT bytesExtra FROM ChatMsg WHERE localId = ?').get(localId) as any
      }

      const extraBytes = row?.BytesExtra ?? row?.bytesExtra ?? null
      if (!extraBytes) return false

      const paths = parseMediaPaths(new Uint8Array(extraBytes.buffer, extraBytes.byteOffset, extraBytes.byteLength))
      for (const relPath of paths) {
        const resolved = resolveMediaPath(relPath, currentDataDir)
        if (resolved) {
          shell.showItemInFolder(resolved)
          return true
        }
      }
      return false
    } catch {
      return false
    }
  })

  // Open media file with system default program
  ipcMain.handle(IPC_CHANNELS.OPEN_FILE, async (_event, messageId: string) => {
    if (!currentDataDir || !msgDb) return false
    try {
      const localId = parseInt(messageId.replace('local_', ''), 10)
      if (isNaN(localId)) return false

      const ver = (() => {
        try { msgDb!.prepare('SELECT 1 FROM MSG LIMIT 0').run(); return 4 }
        catch { return 3 }
      })()

      let row: { BytesExtra?: Buffer | null; bytesExtra?: Buffer | null } | undefined
      if (ver === 4) {
        row = msgDb!.prepare('SELECT BytesExtra FROM MSG WHERE local_id = ?').get(localId) as any
      } else {
        row = msgDb!.prepare('SELECT bytesExtra FROM ChatMsg WHERE localId = ?').get(localId) as any
      }

      const extraBytes = row?.BytesExtra ?? row?.bytesExtra ?? null
      if (!extraBytes) return false

      const paths = parseMediaPaths(new Uint8Array(extraBytes.buffer, extraBytes.byteOffset, extraBytes.byteLength))
      for (const relPath of paths) {
        const resolved = resolveMediaPath(relPath, currentDataDir)
        if (resolved) {
          const result = await shell.openPath(resolved)
          return !result || result === ''
        }
      }
      return false
    } catch {
      return false
    }
  })

  // ── Media Gallery ──
  ipcMain.handle(IPC_CHANNELS.GET_MEDIA_MESSAGES, async (_event, { sessionId, offset, limit }) => {
    if (!msgDb) return { messages: [], total: 0, hasMore: false }
    const talkerId = parseInt(sessionId, 10)
    if (isNaN(talkerId)) return { messages: [], total: 0, hasMore: false }

    const total = queryMediaCount(msgDb, talkerId)
    const messages = queryMediaMessages(msgDb, talkerId, limit, offset)
    const hasMore = offset + limit < total

    return { messages, total, hasMore }
  })

  // Show a file path in system file explorer
  ipcMain.on(IPC_CHANNELS.SHOW_PATH_IN_FOLDER, (_event, filePath: string) => {
    shell.showItemInFolder(filePath)
  })

  // ── Export ──
  ipcMain.handle(
    IPC_CHANNELS.EXPORT_CHAT,
    async (event, { sessionId, format, outputPath, timeRange, messageTypes, messageIds }) => {
      if (!msgDb) return { success: false, filePath: '' }

      const talkerId = parseInt(sessionId, 10)
      if (isNaN(talkerId)) return { success: false, filePath: '' }

      const senderWindow = BrowserWindow.fromWebContents(event.sender)
      const result = await exportChatToFile(
        msgDb!,
        talkerId,
        format,
        outputPath,
        timeRange,
        messageTypes,
        messageIds,
        (progress) => {
          if (senderWindow && !senderWindow.isDestroyed()) {
            senderWindow.webContents.send(IPC_CHANNELS.EXPORT_PROGRESS, progress)
          }
        }
      )
      return result
    }
  )

  ipcMain.handle(IPC_CHANNELS.CANCEL_EXPORT, async (_event, jobId) => {
    return cancelExportJob(jobId)
  })

  ipcMain.handle(IPC_CHANNELS.SHOW_SAVE_DIALOG, async (_event, { defaultName, filters }) => {
    const win = BrowserWindow.getFocusedWindow()
    if (!win) return { cancelled: true, filePath: '' }
    const result = await dialog.showSaveDialog(win, {
      defaultPath: defaultName,
      filters: filters || [{ name: 'All Files', extensions: ['*'] }]
    })
    return { cancelled: result.canceled, filePath: result.filePath || '' }
  })
}
