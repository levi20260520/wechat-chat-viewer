/**
 * test-db.ts — 验证完整链路：
 *   密钥 → 打开加密 SQLite → 读取表 → 查询消息 → 导出样例
 *
 * 用法:
 *   npx tsx scripts/test-db.ts <数据库路径> [密钥]
 *   npx tsx scripts/test-db.ts ./tests/fixtures/test_decrypted_v2/de_ChatMsg.db
 *   npx tsx scripts/test-db.ts ./tests/fixtures/test_wal/ChatMsg.db <hex-key>
 */

import Database from "better-sqlite3-multiple-ciphers";
import fs from "fs";
import path from "path";
import crypto from "crypto";

const dbPath = process.argv[2];
const key = process.argv[3];

if (!dbPath) {
  console.log("用法: npx tsx scripts/test-db.ts <数据库路径> [密钥]");
  process.exit(1);
}

if (!fs.existsSync(dbPath)) {
  console.error("❌ 数据库文件不存在:", dbPath);
  process.exit(1);
}

// ============================================================
// 自定义 AES 页级解密 (WeChat v3/v4)
// ============================================================
const SQLITE_HEADER = Buffer.from("SQLite format 3\x00");
const PAGE_SIZE = 4096;
const KEY_SIZE = 32;
const SALT_SIZE = 16;

interface CipherParams {
  hashAlgo: string;
  kdfIter: number;
  hmacSize: number;
  reserve: number;
}

const V3_PARAMS: CipherParams = { hashAlgo: "sha1", kdfIter: 64000, hmacSize: 20, reserve: 48 };
const V4_PARAMS: CipherParams = { hashAlgo: "sha512", kdfIter: 256000, hmacSize: 32, reserve: 48 };

function tryDecryptPage1(blist: Buffer, password: Buffer, params: CipherParams): Buffer | null {
  const salt = blist.subarray(0, SALT_SIZE);
  const first = blist.subarray(SALT_SIZE, PAGE_SIZE);
  const encData = first.subarray(0, first.length - params.reserve);
  const reserved = first.subarray(first.length - params.reserve);

  const key = crypto.pbkdf2Sync(password, salt, params.kdfIter, KEY_SIZE, params.hashAlgo);
  const macSalt = Buffer.from(salt.map((b) => b ^ 58));
  const macKey = crypto.pbkdf2Sync(key, macSalt, 2, KEY_SIZE, params.hashAlgo);

  const hmacInput = Buffer.concat([encData, reserved.subarray(0, 16), Buffer.from([1, 0, 0, 0])]);
  const computedHmac = crypto.createHmac(params.hashAlgo, macKey).update(hmacInput).digest();
  const expectedHmac = reserved.subarray(16, 16 + params.hmacSize);
  if (!computedHmac.equals(expectedHmac)) return null;

  const iv = reserved.subarray(0, 16);
  const decipher = crypto.createDecipheriv("aes-256-cbc", key, iv);
  decipher.setAutoPadding(false);
  return Buffer.concat([decipher.update(encData), decipher.final(), reserved]);
}

function decryptPage(buffer: Buffer, key: Buffer, params: CipherParams, hasSalt: boolean): Buffer {
  const data = hasSalt ? buffer.subarray(SALT_SIZE) : buffer;
  const encData = data.subarray(0, data.length - params.reserve);
  const reserved = data.subarray(data.length - params.reserve);
  const iv = reserved.subarray(0, 16);
  const decipher = crypto.createDecipheriv("aes-256-cbc", key, iv);
  decipher.setAutoPadding(false);
  return Buffer.concat([decipher.update(encData), decipher.final(), reserved]);
}

function tryCustomDecrypt(filePath: string, keyHex: string): string | null {
  const password = Buffer.from(keyHex, "hex");
  const blist = fs.readFileSync(filePath);
  if (blist.length % PAGE_SIZE !== 0) return null;

  let params: CipherParams | null = null;
  for (const p of [V3_PARAMS, V4_PARAMS]) {
    if (tryDecryptPage1(blist, password, p)) {
      params = p;
      break;
    }
  }
  if (!params) return null;

  const salt = blist.subarray(0, SALT_SIZE);
  const key = crypto.pbkdf2Sync(password, salt, params.kdfIter, KEY_SIZE, params.hashAlgo);

  const pages: Buffer[] = [];
  // Page 1: strip salt first
  pages.push(decryptPage(blist.subarray(0, PAGE_SIZE), key, params, true));
  for (let offset = PAGE_SIZE; offset < blist.length; offset += PAGE_SIZE) {
    pages.push(decryptPage(blist.subarray(offset, offset + PAGE_SIZE), key, params, false));
  }

  // WAL merge
  const walPath = filePath + "-wal";
  if (fs.existsSync(walPath)) {
    try {
      const walBuf = fs.readFileSync(walPath);
      const walPages: Record<number, Buffer> = {};
      let off = 32;
      while (off + 24 <= walBuf.length) {
        const pageNum = walBuf.readUInt32BE(off);
        const frameStart = off + 24;
        const frameEnd = frameStart + PAGE_SIZE;
        if (frameEnd > walBuf.length) break;
        walPages[pageNum] = decryptPage(
          walBuf.subarray(frameStart, frameEnd),
          key,
          params,
          pageNum === 1
        );
        off = frameEnd;
      }
      let maxPage = pages.length;
      for (const p of Object.keys(walPages).map(Number)) if (p > maxPage) maxPage = p;
      const merged: Buffer[] = [SQLITE_HEADER];
      for (let i = 1; i <= maxPage; i++) merged.push(walPages[i] || pages[i - 1]);
      const outBuf = Buffer.concat(merged);
      const tmpDir = path.join(process.cwd(), "tests", "fixtures", ".tmp");
      if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
      const tmpPath = path.join(tmpDir, `_dec_wal_${path.basename(filePath)}`);
      fs.writeFileSync(tmpPath, outBuf);
      return tmpPath;
    } catch { /* fall through */ }
  }

  const outBuf = Buffer.concat([SQLITE_HEADER, ...pages]);
  const tmpDir = path.join(process.cwd(), "tests", "fixtures", ".tmp");
  if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
  const tmpPath = path.join(tmpDir, `_dec_${path.basename(filePath)}`);
  fs.writeFileSync(tmpPath, outBuf);
  return tmpPath;
}

// ============================================================
// 打开数据库 (自动尝试 3 种方式)
// ============================================================
function openDb(filePath: string): Database.Database {
  // 1) 纯文本 SQLite
  try {
    const db = new Database(filePath, { readonly: true, fileMustExist: true });
    db.prepare("SELECT 1").get();
    console.log("   ℹ 纯文本 SQLite 打开");
    return db;
  } catch { /* continue */ }

  // 2) SQLCipher PRAGMA key
  if (key) {
    try {
      const db = new Database(filePath, { readonly: true, fileMustExist: true });
      db.pragma(`key = '${key}'`);
      db.pragma("cipher_compatibility = 4");
      db.prepare("SELECT 1").get();
      console.log("   ℹ SQLCipher PRAGMA key 打开");
      return db;
    } catch { /* continue */ }
    try {
      const db = new Database(filePath, { readonly: true, fileMustExist: true });
      db.pragma(`key = '${key}'`);
      db.pragma("cipher_compatibility = 3");
      db.prepare("SELECT 1").get();
      console.log("   ℹ SQLCipher v3 PRAGMA key 打开");
      return db;
    } catch { /* continue */ }
  }

  // 3) 自定义 AES 页级解密
  if (key) {
    const decPath = tryCustomDecrypt(filePath, key);
    if (decPath) {
      console.log("   ℹ 自定义 AES 页级解密 + WAL 合并打开");
      return new Database(decPath, { readonly: true, fileMustExist: true });
    }
  }

  throw new Error("无法打开数据库 — 尝试了纯文本 / SQLCipher / 自定义解密均失败");
}

// ============================================================
// 自动检测列名 (v3 vs v4)
// ============================================================
function detectColumns(
  db: Database.Database,
  table: string
): { id: string; type: string; content: string; sender: string; time: string; talker: string } {
  const cols: string[] = db
    .prepare(`PRAGMA table_info([${table}])`)
    .all()
    .map((c: any) => c.name);

  const find = (candidates: string[]): string => {
    for (const c of candidates) if (cols.includes(c)) return c;
    throw new Error(`No matching column found in [${table}] for: ${candidates.join(", ")}`);
  };

  return {
    id: find(["local_id", "localId", "id"]),
    type: find(["Type", "type"]),
    content: find(["Content", "strContent", "content"]),
    sender: find(["IsSender", "isSender"]),
    time: find(["CreateTime", "createTime"]),
    talker: find(["TalkerId", "talkerId"]),
  };
}

// ============================================================
// 主流程
// ============================================================
console.log("═".repeat(55));
console.log("  test-db — 数据库完整链路验证");
console.log("═".repeat(55));
console.log(`  数据库 : ${dbPath}`);
console.log(`  密钥   : ${key ? key.slice(0, 16) + "..." : "(无 — 纯文本模式)"}`);
if (key) {
  const stat = fs.statSync(dbPath);
  console.log(`  文件大小: ${(stat.size / 1024).toFixed(0)} KB`);
}
console.log("");

let db: Database.Database;
try {
  db = openDb(dbPath);
} catch (err: any) {
  console.error("❌ 打开失败:", err.message);
  process.exit(1);
}

try {
  // Step 1: 列出所有表
  console.log("─".repeat(48));
  console.log("📋 Step 1 — 表列表");
  const tables = db
    .prepare("SELECT name, type FROM sqlite_master WHERE type IN ('table','view') ORDER BY type, name")
    .all() as { name: string; type: string }[];
  const userTables = tables.filter((t) => !t.name.startsWith("sqlite_"));
  console.log(`  共 ${userTables.length} 个用户表/视图:`);
  for (const t of userTables) {
    const rowCount = db.prepare(`SELECT COUNT(*) as c FROM [${t.name}]`).get() as { c: number };
    console.log(`  [${t.type}] ${t.name}  (${rowCount.c.toLocaleString()} 行)`);
  }

  // Step 2: 找到消息表
  console.log("\n─".repeat(48));
  console.log("📋 Step 2 — 消息表检测");
  const candidates = ["MSG", "ChatMsg"];
  let msgTable = "";
  for (const cand of candidates) {
    const exists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = ?").get(cand);
    if (exists) {
      msgTable = cand;
      break;
    }
  }
  if (!msgTable) {
    console.log("  ⚠ 未找到 MSG/ChatMsg 表，显示非空表样例:");
    for (const t of userTables.filter((t) => t.type === "table")) {
      const rc = db.prepare(`SELECT COUNT(*) as c FROM [${t.name}]`).get() as { c: number };
      if (rc.c === 0) continue;
      const rows = db.prepare(`SELECT * FROM [${t.name}] LIMIT 2`).all();
      console.log(`\n  [${t.name}] 前 2 行:`);
      for (const row of rows) {
        const obj: Record<string, any> = {};
        for (const [k, v] of Object.entries(row as object)) {
          if (Buffer.isBuffer(v)) obj[k] = `<Buffer ${v.length}B>`;
          else if (typeof v === "string" && v.length > 60) obj[k] = v.slice(0, 60) + "...";
          else obj[k] = v;
        }
        console.log(`    ${JSON.stringify(obj)}`);
      }
    }
    process.exit(0);
  }

  const cols = detectColumns(db, msgTable);
  console.log(`  消息表: ${msgTable}`);
  console.log(`  列映射: id=${cols.id}, type=${cols.type}, content=${cols.content}, sender=${cols.sender}, time=${cols.time}`);

  // Step 3: 消息统计
  console.log("\n─".repeat(48));
  console.log("📋 Step 3 — 消息统计");

  const totalMsg = db.prepare(`SELECT COUNT(*) as c FROM ${msgTable}`).get() as { c: number };
  console.log(`  总消息数: ${totalMsg.c.toLocaleString()}`);

  if (totalMsg.c === 0) {
    console.log("  ⚠ 消息表为空，无法进一步测试消息查询和导出");
    console.log("\n  提示: 该数据库可能是空测试数据。");
    console.log("  请使用包含实际消息的加密数据库和密钥重新测试:");
    console.log("    npx tsx scripts/test-db.ts <实际Msg目录/ChatMsg.db> <密钥>");
    db.close();
    process.exit(0);
  }

  const typeStats = db
    .prepare(`SELECT ${cols.type}, COUNT(*) as cnt FROM ${msgTable} GROUP BY ${cols.type} ORDER BY cnt DESC`)
    .all() as Record<string, number>[];
  const TYPE_NAMES: Record<number, string> = {
    1: "TEXT", 2: "IMAGE", 3: "VOICE", 4: "VIDEO", 5: "FILE",
    6: "LINK", 7: "LOCATION", 8: "STICKER", 9: "CARD", 10: "SYSTEM",
  };
  console.log("  消息类型分布:");
  for (const r of typeStats) {
    const name = TYPE_NAMES[Number(r[cols.type])] || `type_${r[cols.type]}`;
    console.log(`    ${name}: ${r.cnt.toLocaleString()}`);
  }

  // Step 4: 最新消息
  console.log("\n─".repeat(48));
  console.log("📋 Step 4 — 最新消息样例");

  const latest = db
    .prepare(
      `SELECT ${cols.id}, ${cols.type}, ${cols.content}, ${cols.sender}, ${cols.time}, ${cols.talker}
       FROM ${msgTable}
       ORDER BY ${cols.time} DESC
       LIMIT 5`
    )
    .all() as Record<string, any>[];

  console.log(`  最新 ${latest.length} 条:`);
  for (const m of latest) {
    const dir = m[cols.sender] ? "→" : "←";
    const typeName = TYPE_NAMES[Number(m[cols.type])] || `type_${m[cols.type]}`;
    const raw = m[cols.content];
    const preview =
      typeof raw === "string" ? raw.slice(0, 60).replace(/\n/g, "\\n") :
      raw === null ? "<null>" :
      Buffer.isBuffer(raw) ? `<Buffer ${raw.length}B>` :
      `<${typeof raw}>`;
    const ts = m[cols.time] ? new Date(Number(m[cols.time]) * 1000).toISOString().replace("T", " ").slice(0, 19) : "?";
    console.log(`   ${dir} [${typeName}] ${ts} | ${preview}`);
  }

  // Step 5: 导出样例
  console.log("\n─".repeat(48));
  console.log("📋 Step 5 — 导出样例 (JSON)");

  const sample = db
    .prepare(
      `SELECT ${cols.id}, ${cols.type}, ${cols.content}, ${cols.sender}, ${cols.time}, ${cols.talker}
       FROM ${msgTable}
       ORDER BY ${cols.time} DESC
       LIMIT 10`
    )
    .all();

  const exportPath = path.join(process.cwd(), "tests", "fixtures", ".tmp", `sample_export_${Date.now()}.json`);
  const exportDir = path.dirname(exportPath);
  if (!fs.existsSync(exportDir)) fs.mkdirSync(exportDir, { recursive: true });
  fs.writeFileSync(exportPath, JSON.stringify(sample, null, 2), "utf-8");
  console.log(`  ✅ ${sample.length} 条消息 → ${exportPath}`);

  // Summary
  console.log("\n" + "═".repeat(55));
  console.log("  ✅ 完整链路验证通过");
  console.log("═".repeat(55));
  console.log(`  解密 → 读表 (${userTables.length} 个) → ${totalMsg.c.toLocaleString()} 条消息 → 导出 ${sample.length} 条`);
} finally {
  db.close();
}
