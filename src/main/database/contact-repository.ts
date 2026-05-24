import type Database from 'better-sqlite3-multiple-ciphers'

export interface RawContactRow {
  UserName: string
  Alias: string | null
  NickName: string | null
  Remark: string | null
  AvatarImgPath: string | null
  Type: number
}

export interface RawSessionRow {
  TalkerId: number
  UserName: string
  UnreadCount: number
  IsMuted: number
  IsPinned: number
}

export interface RawChatRoomRow {
  ChatRoomId: string
  DisplayName: string | null
  MemberList: string | null
  OwnerId: string | null
  Notice: string | null
}

function detectVersion(db: Database.Database): 3 | 4 {
  // v3 Contact has 'EncryptUserName' column, v4 does not
  try {
    const cols = db.pragma('table_info(Contact)') as { name: string }[]
    return cols.some((c) => c.name === 'EncryptUserName') ? 3 : 4
  } catch {
    return 4
  }
}

export function queryContacts(db: Database.Database): RawContactRow[] {
  const ver = detectVersion(db)

  if (ver === 3) {
    // v3: UserName, Alias, EncryptUserName, DelFlag, Type, Remark, NickName, ...
    // Avatar is in BigHeadImgUrl/SmallHeadImgUrl (URLs), not a local path
    const stmt = db.prepare(`
      SELECT
        UserName, Alias, NickName, Remark,
        COALESCE(SmallHeadImgUrl, BigHeadImgUrl, '') as AvatarImgPath,
        Type
      FROM Contact
      WHERE UserName IS NOT NULL AND UserName != ''
      ORDER BY NickName
    `)
    return stmt.all() as RawContactRow[]
  }

  // v4
  const stmt = db.prepare(`
    SELECT UserName, Alias, NickName, Remark, AvatarImgPath, Type
    FROM Contact
    WHERE UserName IS NOT NULL AND UserName != ''
    ORDER BY NickName
  `)
  return stmt.all() as RawContactRow[]
}

export function querySessions(db: Database.Database): RawSessionRow[] {
  const ver = detectVersion(db)

  if (ver === 3) {
    // v3 Session: strUsrName, nUnReadCount, nStatus, nIsSend, strContent, nMsgType, nMsgLocalID, nTime, ...
    const stmt = db.prepare(`
      SELECT
        rowid as TalkerId,
        strUsrName as UserName,
        nUnReadCount as UnreadCount,
        CASE WHEN nStatus = 1 THEN 1 ELSE 0 END as IsMuted,
        0 as IsPinned
      FROM Session
      ORDER BY nTime DESC
    `)
    return stmt.all() as RawSessionRow[]
  }

  // v4
  const stmt = db.prepare(`
    SELECT TalkerId, '' as UserName, UnreadCount, IsMuted, IsPinned
    FROM Session
    ORDER BY UnreadCount DESC
  `)
  return stmt.all() as RawSessionRow[]
}

export function queryUserNameById(db: Database.Database, rowId: number): string | null {
  const ver = detectVersion(db)

  if (ver === 3) {
    // v3 uses Name2ID_v1 in ChatMsg.db, not in MicroMsg
    // Try Name2ID_v1 first
    try {
      const stmt = db.prepare('SELECT usrName as UserName FROM Name2ID_v1 WHERE rowid = ?')
      const row = stmt.get(rowId) as { UserName: string } | undefined
      if (row) return row.UserName
    } catch {
      // fall through to v4
    }
  }

  try {
    const stmt = db.prepare('SELECT UserName FROM Name2ID WHERE rowid = ?')
    const row = stmt.get(rowId) as { UserName: string } | undefined
    return row ? row.UserName : null
  } catch {
    return null
  }
}

export function queryChatRoom(db: Database.Database, chatRoomId: string): RawChatRoomRow | null {
  try {
    const stmt = db.prepare('SELECT * FROM ChatRoom WHERE ChatRoomId = ?')
    const row = stmt.get(chatRoomId) as RawChatRoomRow | undefined
    return row || null
  } catch {
    return null
  }
}
