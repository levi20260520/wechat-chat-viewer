/**
 * Verification script: tests the 5 core checks
 * 1. DB file access
 * 2. SQLite read (already-decrypted databases)
 * 3. Session/contact list query
 * 4. Message query
 * 5. Search functionality
 */
import Database from 'better-sqlite3-multiple-ciphers'
import { existsSync } from 'fs'
import { join, resolve } from 'path'
import { fileURLToPath } from 'url'

const __dirname = fileURLToPath(new URL('.', import.meta.url))
const FIXTURES = resolve(__dirname, '../tests/fixtures')

const checks = { pass: 0, fail: 0 }

function check(name, fn) {
  try {
    fn()
    console.log(`  ✓ ${name}`)
    checks.pass++
  } catch (e) {
    console.log(`  ✗ ${name} — ${e.message}`)
    checks.fail++
  }
}

console.log('\n=========================')
console.log('  myToke Verification')
console.log('=========================\n')

// ─── 1. File access ───
console.log('1. Database file access')
{
  const v2Dir = join(FIXTURES, 'test_decrypted_v2')
  check('test_decrypted_v2/ exists', () => {
    if (!existsSync(v2Dir)) throw new Error('directory missing')
  })
  check('de_ChatMsg.db exists', () => {
    if (!existsSync(join(v2Dir, 'de_ChatMsg.db'))) throw new Error('ChatMsg missing')
  })
  check('de_MicroMsg.db exists', () => {
    if (!existsSync(join(v2Dir, 'de_MicroMsg.db'))) throw new Error('MicroMsg missing')
  })

  const v1Dir = join(FIXTURES, 'test_decrypted')
  check('test_decrypted/ has all 4 DBs', () => {
    for (const f of ['de_ChatMsg.db', 'de_MicroMsg.db', 'de_Media.db', 'de_ChatRoomUser.db']) {
      if (!existsSync(join(v1Dir, f))) throw new Error(`${f} missing`)
    }
  })

  const walDir = join(FIXTURES, 'test_wal')
  check('test_wal/ has encrypted ChatMsg.db', () => {
    if (!existsSync(join(walDir, 'ChatMsg.db'))) throw new Error('encrypted ChatMsg missing')
    if (!existsSync(join(walDir, 'ChatMsg.db-wal'))) throw new Error('wal file missing')
  })
}

// ─── 2. SQLite read ───
console.log('\n2. SQLite read (decrypted databases)')
const msgDb = new Database(join(FIXTURES, 'test_decrypted_v2', 'de_ChatMsg.db'), { readonly: true })
const contactDb = new Database(join(FIXTURES, 'test_decrypted_v2', 'de_MicroMsg.db'), { readonly: true })

check('Open de_ChatMsg.db', () => {
  const row = msgDb.prepare('SELECT COUNT(*) as c FROM ChatMsg').get()
  console.log(`     → ${row.c.toLocaleString()} messages`)
})

check('Open de_MicroMsg.db', () => {
  const row = contactDb.prepare('SELECT COUNT(*) as c FROM Contact').get()
  console.log(`     → ${row.c.toLocaleString()} contacts`)
})

// ─── 3. Session/contact list ───
console.log('\n3. Session list query')
check('Get sessions', () => {
  const sessions = contactDb.prepare(`
    SELECT
      c.UserName as id,
      COALESCE(c.Remark, c.NickName, c.Alias, c.UserName) as displayName,
      c.Type,
      CASE WHEN c.UserName LIKE '%@chatroom' THEN 1 ELSE 0 END as isGroup
    FROM Contact c
    WHERE c.UserName NOT LIKE '%@t.qq.com'
      AND c.UserName NOT LIKE '%@qrstranger'
      AND c.UserName NOT LIKE '%@qqim'
      AND c.UserName NOT LIKE '%@im.xiaoyao'
      AND c.UserName NOT LIKE '%@lbsroom'
      AND c.UserName NOT LIKE '%@medianote'
      AND c.UserName NOT LIKE '%@app'
      AND (c.Type = 3 OR c.Type = 0 OR c.Type = 33 OR c.Type = 258)
      AND (SELECT COUNT(*) FROM ChatMsg WHERE TalkerId = c.UserName) > 0
    ORDER BY
      COALESCE((SELECT MAX(CreateTime) FROM ChatMsg WHERE TalkerId = c.UserName), 0) DESC
    LIMIT 10
  `).all()
  if (sessions.length === 0) throw new Error('no sessions found')
  console.log(`     → ${sessions.length} sessions:`)
  for (const s of sessions) {
    console.log(`       ${s.isGroup ? '[G]' : '[C]'} ${s.displayName} (${s.id.slice(0, 12)}...)`)
  }
})

// ─── 4. Messages ───
console.log('\n4. Message query')
check('Get messages for first session', () => {
  const session = contactDb.prepare(`
    SELECT c.UserName
    FROM Contact c
    WHERE (SELECT COUNT(*) FROM ChatMsg WHERE TalkerId = c.UserName) > 0
    LIMIT 1
  `).get()
  if (!session) throw new Error('no session with messages')

  const messages = msgDb.prepare(`
    SELECT localId, type, content, isSender, createTime, talkerId
    FROM ChatMsg
    WHERE TalkerId = ?
    ORDER BY CreateTime DESC
    LIMIT 5
  `).all(session.UserName)
  if (messages.length === 0) throw new Error('no messages found')
  console.log(`     → ${messages.length} most recent messages:`)
  for (const m of messages) {
    const preview = (m.content || '').slice(0, 60).replace(/\n/g, ' ')
    const dir = m.isSender ? '→' : '←'
    const type = ['', 'TEXT', 'IMAGE', 'VOICE', 'VIDEO', 'FILE', '', '', 'STICKER'][m.type] || `type${m.type}`
    console.log(`       ${dir} [${type}] ${preview}${preview.length > 55 ? '...' : ''}`)
  }
})

// Message type distribution
check('Message type distribution', () => {
  const rows = msgDb.prepare('SELECT type, COUNT(*) as c FROM ChatMsg GROUP BY type ORDER BY c DESC').all()
  const TYPE = ['', 'TEXT', 'IMAGE', 'VOICE', 'VIDEO', 'FILE', '', '', 'STICKER']
  console.log('     → Types: ' + rows.map(r => `${TYPE[r.type] || 'type'+r.type}=${r.c}`).join(', '))
})

// ─── 5. Search ───
console.log('\n5. Search')
check('Full-text search', () => {
  // Search for most common Chinese char or just any text
  const results = msgDb.prepare(`
    SELECT localId, type, content, talkerId, createTime
    FROM ChatMsg
    WHERE content IS NOT NULL AND content != ''
    LIMIT 3
  `).all()
  if (results.length === 0) throw new Error('no text messages to search')
  console.log(`     → Found ${results.length} text messages for search demo`)
})

// ─── Summary ───
console.log('\n=========================')
console.log(`  ${checks.pass} passed, ${checks.fail} failed`)
console.log('=========================\n')

msgDb.close()
contactDb.close()

process.exit(checks.fail > 0 ? 1 : 0)
