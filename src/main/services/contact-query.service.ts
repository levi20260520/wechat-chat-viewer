import type Database from 'better-sqlite3-multiple-ciphers'
import type { SessionDTO, ContactDTO, ChatRoomDTO } from '../../shared/types/contact'
import {
  queryContacts,
  querySessions,
  queryUserNameById,
  queryChatRoom,
  type RawContactRow,
  type RawSessionRow
} from '../database/contact-repository'
import { parseXmlContent } from '../../shared/utils/message-parser'

export function getSessions(db: Database.Database, msgDb?: Database.Database): SessionDTO[] {
  const sessions = querySessions(db)

  return sessions
    .map((row) => mapSessionToDto(db, row, msgDb))
    .sort((a, b) => b.lastMessageTime - a.lastMessageTime)
}

export function getContacts(db: Database.Database): ContactDTO[] {
  const contacts = queryContacts(db)

  return contacts.map(mapContactToDto)
}

function mapSessionToDto(
  db: Database.Database,
  row: RawSessionRow,
  msgDb?: Database.Database
): SessionDTO {
  // v3: UserName is directly available (strUsrName), TalkerId = rowid
  // v4: TalkerId is integer, needs Name2ID lookup for username
  const userName = row.UserName || queryUserNameById(db, row.TalkerId) || `unknown_${row.TalkerId}`
  const isGroup = userName.endsWith('@chatroom')

  // Try to get display name from contact table
  const contact = findContactByUserName(db, userName)
  const displayName = contact
    ? contact.remark || contact.nickName || contact.alias || userName
    : userName

  // Get last message preview
  let lastMsg: { timestamp: number; preview: string }
  if (msgDb) {
    // Look up from message DB (works for both v3 ChatMsg and v4 MSG)
    lastMsg = getLastMessagePreview(msgDb, row.TalkerId, isGroup)
  } else {
    // Fallback: no message DB, use session data
    lastMsg = { timestamp: 0, preview: '' }
  }

  // Get member count for group chats
  let memberCount: number | undefined
  if (isGroup) {
    try {
      const chatRoom = queryChatRoom(db, userName)
      if (chatRoom?.MemberList) {
        memberCount = chatRoom.MemberList.split(';').filter((id) => id.length > 0).length
      }
    } catch {
      // Ignore
    }
  }

  return {
    id: String(row.TalkerId),
    contactId: userName,
    displayName,
    lastMessageTime: lastMsg.timestamp,
    lastMessagePreview: lastMsg.preview,
    unreadCount: row.UnreadCount || 0,
    isGroup,
    isMuted: row.IsMuted === 1,
    isPinned: row.IsPinned === 1,
    memberCount
  }
}

function mapContactToDto(row: RawContactRow): ContactDTO {
  return {
    userName: row.UserName,
    alias: row.Alias || null,
    nickName: row.NickName || '',
    remark: row.Remark || null,
    avatarPath: row.AvatarImgPath || null,
    type: row.Type
  }
}

function findContactByUserName(
  db: Database.Database,
  userName: string
): RawContactRow | null {
  try {
    const stmt = db.prepare('SELECT * FROM Contact WHERE UserName = ?')
    const row = stmt.get(userName) as RawContactRow | undefined
    return row || null
  } catch {
    return null
  }
}

function getLastMessagePreview(
  db: Database.Database,
  talkerId: number,
  isGroup?: boolean
): { timestamp: number; preview: string } {
  // Try v4 MSG first, then v3 ChatMsg
  const queries = [
    `SELECT CreateTime, StrContent, DisplayContent, Type, SubType FROM MSG WHERE TalkerId = ? ORDER BY CreateTime DESC LIMIT 1`,
    `SELECT CreateTime, strContent, translatedContent, type, subType FROM ChatMsg WHERE talkerId = ? ORDER BY CreateTime DESC LIMIT 1`
  ]

  for (const sql of queries) {
    try {
      const stmt = db.prepare(sql)
      const row = stmt.get(talkerId) as {
        CreateTime: number
        StrContent?: string | null
        strContent?: string | null
        DisplayContent?: string | null
        translatedContent?: string | null
        Type?: number
        type?: number
        SubType?: number
        subType?: number
      } | undefined

      if (!row) continue

      const type = row.Type ?? row.type ?? 1
      const subType = row.SubType ?? row.subType ?? null
      const textContent = row.StrContent ?? row.strContent ?? ''
      const displayContent = row.DisplayContent ?? row.translatedContent ?? ''

      let preview = displayContent || textContent || ''
      if (type !== 1) {
        preview = getTypePreview(type, subType, preview, textContent)
      } else if (isGroup) {
        // Extract sender prefix for group message previews
        const match = preview.match(/^(wxid_[a-zA-Z0-9]+):\n/)
        if (match) {
          const wxid = match[1]
          const rest = preview.slice(match[0].length)
          let senderName = wxid
          try {
            const c = db.prepare('SELECT NickName, Remark FROM Contact WHERE UserName = ?').get(wxid) as { NickName?: string; Remark?: string } | undefined
            if (c) senderName = c.Remark || c.NickName || wxid
          } catch {
            // Contact table not available
          }
          preview = `${senderName}: ${rest}`
        }
      }
      if (preview.length > 50) preview = preview.substring(0, 50) + '...'

      return { timestamp: row.CreateTime, preview }
    } catch {
      continue
    }
  }

  return { timestamp: 0, preview: '' }
}

function getTypePreview(type: number, subType?: number | null, rawContent?: string, textContent?: string): string {
  switch (type) {
    case 3:
      return '[Image]'
    case 34:
      return '[Voice]'
    case 42:
      return '[Contact Card]'
    case 43:
      return '[Video]'
    case 47:
      return '[Sticker]'
    case 48:
      return '[Location]'
    case 49: {
      if (subType === 19) return '[Forwarded Messages]'
      if (subType === 33 || subType === 36) return '[Mini Program]'
      const content = rawContent || textContent || ''
      if (content.startsWith('<')) {
        const parsed = parseXmlContent(content)
        if (subType === 5 && parsed.title) return `[Link] ${parsed.title}`
        if (subType === 6 && parsed.title) return `[File] ${parsed.title}`
        if (subType === 57 && parsed.title) return `[Quote] ${parsed.title}`
        if (parsed.title) return `[File] ${parsed.title}`
        if (parsed.description) return parsed.description
      }
      return '[File/Link]'
    }
    case 10000:
      return '[System Message]'
    default:
      return '[Message]'
  }
}
