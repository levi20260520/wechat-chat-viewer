import type Database from 'better-sqlite3-multiple-ciphers'
import type { MessageDTO, PaginatedMessages } from '../../shared/types/message'
import { MessageType } from '../../shared/types/message'
import { parseMediaPaths } from '../../shared/utils/message-parser'
import { decompressMessageContent } from '../utils/decompress'
import {
  queryMessages,
  queryMessageCount,
  searchMessages as searchMsgRepo,
  type RawMessageRow
} from '../database/msg-repository'
import { queryUserNameById } from '../database/contact-repository'

// Cache for session group status: TalkerId -> { isGroup, groupName }
const sessionGroupCache = new Map<number, { isGroup: boolean; groupName: string }>()

export function clearSessionGroupCache(): void {
  sessionGroupCache.clear()
}

function resolveSessionGroupStatus(
  msgDb: Database.Database,
  contactDb: Database.Database,
  talkerId: number
): { isGroup: boolean; groupName: string } {
  const cached = sessionGroupCache.get(talkerId)
  if (cached) return cached

  const userName = queryUserNameById(msgDb, talkerId)
  const isGroup = userName ? userName.endsWith('@chatroom') : false
  let groupName = ''
  if (isGroup && userName) {
    try {
      const stmt = contactDb.prepare('SELECT NickName, Remark FROM Contact WHERE UserName = ?')
      const row = stmt.get(userName) as { NickName?: string; Remark?: string } | undefined
      if (row) {
        groupName = row.Remark || row.NickName || userName
      }
    } catch {
      groupName = userName
    }
  }

  const result = { isGroup, groupName }
  sessionGroupCache.set(talkerId, result)
  return result
}

export function getMessages(
  db: Database.Database,
  contactDb: Database.Database,
  sessionId: string,
  offset: number,
  limit: number
): PaginatedMessages {
  const talkerId = parseInt(sessionId, 10)
  if (isNaN(talkerId)) {
    return { messages: [], total: 0, hasMore: false }
  }

  const rows = queryMessages(db, talkerId, limit, offset)
  const total = queryMessageCount(db, talkerId)
  const groupStatus = resolveSessionGroupStatus(db, contactDb, talkerId)

  const messages = rows.map((row) => mapRowToDto(contactDb, row, groupStatus))

  return {
    messages,
    total,
    hasMore: offset + rows.length < total
  }
}

export function searchMessages(
  db: Database.Database,
  contactDb: Database.Database,
  query: string,
  sessionId?: string,
  messageTypes?: number[]
): MessageDTO[] {
  const talkerId = sessionId ? parseInt(sessionId, 10) || null : null
  const rows = searchMsgRepo(db, talkerId, query, 100)

  let messages = rows.map((row) => {
    const groupStatus = resolveSessionGroupStatus(db, contactDb, row.TalkerId)
    return mapRowToDto(contactDb, row, groupStatus)
  })

  if (messageTypes && messageTypes.length > 0) {
    messages = messages.filter((m) => messageTypes.includes(m.type))
  }

  return messages
}

function mapRowToDto(
  db: Database.Database,
  row: RawMessageRow,
  groupStatus: { isGroup: boolean; groupName: string }
): MessageDTO {
  const { type } = row
  const content = decompressMessageContent(type, row.StrContent, row.CompressContent)

  // Parse media paths from BytesExtra
  const extraBytes = row.BytesExtra
    ? new Uint8Array(row.BytesExtra.buffer, row.BytesExtra.byteOffset, row.BytesExtra.byteLength)
    : null
  const mediaPaths = parseMediaPaths(extraBytes)

  // Resolve sender name for group messages: content may have "wxid_xxx:\n" prefix
  let senderName = ''
  let displayContent = content
  if (groupStatus.isGroup && !row.IsSender) {
    const parsed = parseGroupSenderAndContent(content, db)
    senderName = parsed.senderName
    displayContent = parsed.content
  }

  return {
    id: `local_${row.local_id}`,
    serverId: row.MsgSvrID ? String(row.MsgSvrID) : '',
    talkerId: row.TalkerId,
    type: mapMessageType(row.Type),
    subType: row.SubType,
    isSent: row.IsSender === 1,
    timestamp: row.CreateTime,
    sortOrder: row.Sequence || 0,
    content: displayContent,
    compressedContent: row.CompressContent
      ? new Uint8Array(
          row.CompressContent.buffer,
          row.CompressContent.byteOffset,
          row.CompressContent.byteLength
        )
      : null,
    extraData: extraBytes,
    displayText: row.DisplayContent,
    status: row.Status || 0,
    senderName,
    mediaPaths,
    isGroupMessage: groupStatus.isGroup,
    formattedContent: row.DisplayContent || displayContent
  }
}

function parseGroupSenderAndContent(
  content: string,
  db: Database.Database
): { senderName: string; content: string } {
  const match = content.match(/^(wxid_[a-zA-Z0-9]+):\n/)
  if (!match) return { senderName: '', content }

  const wxid = match[1]
  const strippedContent = content.slice(match[0].length)
  let senderName = wxid

  try {
    const stmt = db.prepare(
      'SELECT NickName, Remark, Alias FROM Contact WHERE UserName = ?'
    )
    const contact = stmt.get(wxid) as { NickName?: string; Remark?: string; Alias?: string } | undefined
    if (contact) {
      senderName = contact.Remark || contact.NickName || contact.Alias || wxid
    }
  } catch {
    // Contact table might not be in this DB
  }

  return { senderName, content: strippedContent }
}

function mapMessageType(rawType: number): MessageType {
  if (rawType in MessageType) return rawType as MessageType
  return MessageType.TEXT
}
