import type Database from 'better-sqlite3-multiple-ciphers'

export interface RawMessageRow {
  local_id: number
  MsgSvrID: number | null
  TalkerId: number
  Type: number
  SubType: number | null
  IsSender: number
  CreateTime: number
  Sequence: number | null
  StrContent: string | null
  CompressContent: Buffer | null
  BytesExtra: Buffer | null
  DisplayContent: string | null
  Status: number | null
}

function detectVersion(db: Database.Database): 3 | 4 {
  try {
    db.prepare('SELECT 1 FROM MSG LIMIT 0').run()
    return 4
  } catch {
    return 3
  }
}

function mapV3Row(row: Record<string, unknown>): RawMessageRow {
  return {
    local_id: (row.localId ?? row.local_id ?? 0) as number,
    MsgSvrID: (row.MsgSvrID ?? null) as number | null,
    TalkerId: (row.talkerId ?? row.TalkerId ?? 0) as number,
    Type: (row.type ?? row.Type ?? 0) as number,
    SubType: (row.subType ?? row.SubType ?? null) as number | null,
    IsSender: (row.IsSender ?? 0) as number,
    CreateTime: (row.CreateTime ?? 0) as number,
    Sequence: (row.Sequence ?? row.sequence ?? null) as number | null,
    StrContent: (row.strContent ?? row.StrContent ?? null) as string | null,
    CompressContent: (row.bytesTrans ?? row.CompressContent ?? null) as Buffer | null,
    BytesExtra: (row.bytesExtra ?? row.BytesExtra ?? null) as Buffer | null,
    DisplayContent: (row.DisplayContent ?? row.translatedContent ?? null) as string | null,
    Status: (row.Status ?? 0) as number | null
  }
}

export function queryMessages(
  db: Database.Database,
  talkerId: number,
  limit: number,
  offset: number
): RawMessageRow[] {
  const ver = detectVersion(db)

  if (ver === 3) {
    const stmt = db.prepare(`
      SELECT
        localId, MsgSvrID, talkerId, type, SubType, IsSender,
        CreateTime, Sequence, strContent, bytesTrans,
        bytesExtra, translatedContent, Status
      FROM ChatMsg
      WHERE talkerId = ?
      ORDER BY CreateTime DESC
      LIMIT ? OFFSET ?
    `)
    const rows = stmt.all(talkerId, limit, offset) as Record<string, unknown>[]
    return rows.map(mapV3Row)
  }

  // v4
  const stmt = db.prepare(`
    SELECT
      local_id, MsgSvrID, TalkerId, Type, SubType, IsSender,
      CreateTime, Sequence, StrContent, CompressContent,
      BytesExtra, DisplayContent, Status
    FROM MSG
    WHERE TalkerId = ?
    ORDER BY CreateTime DESC, Sequence DESC
    LIMIT ? OFFSET ?
  `)
  return stmt.all(talkerId, limit, offset) as RawMessageRow[]
}

export function queryMessageCount(db: Database.Database, talkerId: number): number {
  const ver = detectVersion(db)

  if (ver === 3) {
    const stmt = db.prepare('SELECT COUNT(*) as c FROM ChatMsg WHERE talkerId = ?')
    return (stmt.get(talkerId) as { c: number }).c
  }

  const stmt = db.prepare('SELECT COUNT(*) as c FROM MSG WHERE TalkerId = ?')
  return (stmt.get(talkerId) as { c: number }).c
}

export function queryMessageOffset(
  db: Database.Database,
  talkerId: number,
  localId: number
): number | null {
  const ver = detectVersion(db)

  // Get the timestamp and sequence of the target message
  let targetRow: { CreateTime?: number; Sequence?: number; createTime?: number; sequence?: number } | undefined

  if (ver === 4) {
    targetRow = db.prepare(
      'SELECT CreateTime, Sequence FROM MSG WHERE TalkerId = ? AND local_id = ?'
    ).get(talkerId, localId) as any
  } else {
    targetRow = db.prepare(
      'SELECT CreateTime as createTime, Sequence as sequence FROM ChatMsg WHERE talkerId = ? AND localId = ?'
    ).get(talkerId, localId) as any
  }

  if (!targetRow) return null

  const ts = targetRow.CreateTime ?? targetRow.createTime ?? 0
  const seq = targetRow.Sequence ?? targetRow.sequence ?? 0

  // Count how many messages are newer (appear before in DESC order)
  if (ver === 4) {
    const stmt = db.prepare(
      'SELECT COUNT(*) as c FROM MSG WHERE TalkerId = ? AND (CreateTime > ? OR (CreateTime = ? AND Sequence > ?))'
    )
    return (stmt.get(talkerId, ts, ts, seq) as { c: number }).c
  }

  const stmt = db.prepare(
    'SELECT COUNT(*) as c FROM ChatMsg WHERE talkerId = ? AND (CreateTime > ? OR (CreateTime = ? AND Sequence > ?))'
  )
  return (stmt.get(talkerId, ts, ts, seq) as { c: number }).c
}

export interface SessionStats {
  totalCount: number
  mediaCount: number
  firstTimestamp: number | null
  lastTimestamp: number | null
}

export function queryDateOffset(
  db: Database.Database,
  talkerId: number,
  timestamp: number
): number | null {
  const ver = detectVersion(db)

  // Count messages newer than the given timestamp (offset in DESC order)
  if (ver === 4) {
    const stmt = db.prepare(
      'SELECT COUNT(*) as c FROM MSG WHERE TalkerId = ? AND CreateTime >= ?'
    )
    return (stmt.get(talkerId, timestamp) as { c: number }).c
  }

  const stmt = db.prepare(
    'SELECT COUNT(*) as c FROM ChatMsg WHERE talkerId = ? AND CreateTime >= ?'
  )
  return (stmt.get(talkerId, timestamp) as { c: number }).c
}

export function querySessionStats(
  db: Database.Database,
  talkerId: number
): SessionStats {
  const ver = detectVersion(db)

  if (ver === 4) {
    const countStmt = db.prepare('SELECT COUNT(*) as c FROM MSG WHERE TalkerId = ?')
    const mediaStmt = db.prepare('SELECT COUNT(*) as c FROM MSG WHERE TalkerId = ? AND Type IN (3, 43)')
    const firstStmt = db.prepare('SELECT CreateTime FROM MSG WHERE TalkerId = ? ORDER BY CreateTime ASC LIMIT 1')
    const lastStmt = db.prepare('SELECT CreateTime FROM MSG WHERE TalkerId = ? ORDER BY CreateTime DESC LIMIT 1')

    const total = (countStmt.get(talkerId) as { c: number }).c
    const media = (mediaStmt.get(talkerId) as { c: number }).c
    const first = firstStmt.get(talkerId) as { CreateTime: number } | undefined
    const last = lastStmt.get(talkerId) as { CreateTime: number } | undefined

    return {
      totalCount: total,
      mediaCount: media,
      firstTimestamp: first?.CreateTime ?? null,
      lastTimestamp: last?.CreateTime ?? null
    }
  }

  // v3
  const countStmt = db.prepare('SELECT COUNT(*) as c FROM ChatMsg WHERE talkerId = ?')
  const mediaStmt = db.prepare('SELECT COUNT(*) as c FROM ChatMsg WHERE talkerId = ? AND type IN (3, 43)')
  const firstStmt = db.prepare('SELECT CreateTime FROM ChatMsg WHERE talkerId = ? ORDER BY CreateTime ASC LIMIT 1')
  const lastStmt = db.prepare('SELECT CreateTime FROM ChatMsg WHERE talkerId = ? ORDER BY CreateTime DESC LIMIT 1')

  const total = (countStmt.get(talkerId) as { c: number }).c
  const media = (mediaStmt.get(talkerId) as { c: number }).c
  const first = firstStmt.get(talkerId) as { CreateTime: number } | undefined
  const last = lastStmt.get(talkerId) as { CreateTime: number } | undefined

  return {
    totalCount: total,
    mediaCount: media,
    firstTimestamp: first?.CreateTime ?? null,
    lastTimestamp: last?.CreateTime ?? null
  }
}

export function queryMediaMessages(
  db: Database.Database,
  talkerId: number,
  limit: number,
  offset: number
): RawMessageRow[] {
  const ver = detectVersion(db)

  if (ver === 3) {
    const stmt = db.prepare(`
      SELECT
        localId, MsgSvrID, talkerId, type, SubType, IsSender,
        CreateTime, Sequence, strContent, bytesTrans,
        bytesExtra, translatedContent, Status
      FROM ChatMsg
      WHERE talkerId = ? AND type IN (3, 43)
      ORDER BY CreateTime DESC
      LIMIT ? OFFSET ?
    `)
    const rows = stmt.all(talkerId, limit, offset) as Record<string, unknown>[]
    return rows.map(mapV3Row)
  }

  const stmt = db.prepare(`
    SELECT
      local_id, MsgSvrID, TalkerId, Type, SubType, IsSender,
      CreateTime, Sequence, StrContent, CompressContent,
      BytesExtra, DisplayContent, Status
    FROM MSG
    WHERE TalkerId = ? AND Type IN (3, 43)
    ORDER BY CreateTime DESC, Sequence DESC
    LIMIT ? OFFSET ?
  `)
  return stmt.all(talkerId, limit, offset) as RawMessageRow[]
}

export function queryMediaCount(
  db: Database.Database,
  talkerId: number
): number {
  const ver = detectVersion(db)

  if (ver === 3) {
    const stmt = db.prepare('SELECT COUNT(*) as c FROM ChatMsg WHERE talkerId = ? AND type IN (3, 43)')
    return (stmt.get(talkerId) as { c: number }).c
  }

  const stmt = db.prepare('SELECT COUNT(*) as c FROM MSG WHERE TalkerId = ? AND Type IN (3, 43)')
  return (stmt.get(talkerId) as { c: number }).c
}

export function searchMessages(
  db: Database.Database,
  talkerId: number | null,
  query: string,
  limit: number
): RawMessageRow[] {
  const ver = detectVersion(db)

  if (ver === 3) {
    if (talkerId) {
      const stmt = db.prepare(`
        SELECT
          localId, MsgSvrID, talkerId, type, SubType, IsSender,
          CreateTime, Sequence, strContent, bytesTrans,
          bytesExtra, translatedContent, Status
        FROM ChatMsg
        WHERE talkerId = ?
          AND (strContent LIKE '%' || ? || '%' OR translatedContent LIKE '%' || ? || '%')
        ORDER BY CreateTime DESC
        LIMIT ?
      `)
      const rows = stmt.all(talkerId, query, query, limit) as Record<string, unknown>[]
      return rows.map(mapV3Row)
    } else {
      const stmt = db.prepare(`
        SELECT
          localId, MsgSvrID, talkerId, type, SubType, IsSender,
          CreateTime, Sequence, strContent, bytesTrans,
          bytesExtra, translatedContent, Status
        FROM ChatMsg
        WHERE strContent LIKE '%' || ? || '%' OR translatedContent LIKE '%' || ? || '%'
        ORDER BY CreateTime DESC
        LIMIT ?
      `)
      const rows = stmt.all(query, query, limit) as Record<string, unknown>[]
      return rows.map(mapV3Row)
    }
  }

  // v4
  if (talkerId) {
    const stmt = db.prepare(`
      SELECT
        local_id, MsgSvrID, TalkerId, Type, SubType, IsSender,
        CreateTime, Sequence, StrContent, CompressContent,
        BytesExtra, DisplayContent, Status
      FROM MSG
      WHERE TalkerId = ?
        AND (StrContent LIKE '%' || ? || '%' OR DisplayContent LIKE '%' || ? || '%')
      ORDER BY CreateTime DESC
      LIMIT ?
    `)
    return stmt.all(talkerId, query, query, limit) as RawMessageRow[]
  } else {
    const stmt = db.prepare(`
      SELECT
        local_id, MsgSvrID, TalkerId, Type, SubType, IsSender,
        CreateTime, Sequence, StrContent, CompressContent,
        BytesExtra, DisplayContent, Status
      FROM MSG
      WHERE StrContent LIKE '%' || ? || '%' OR DisplayContent LIKE '%' || ? || '%'
      ORDER BY CreateTime DESC
      LIMIT ?
    `)
    return stmt.all(query, query, limit) as RawMessageRow[]
  }
}
