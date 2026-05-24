// Raw AES-256-CBC page-by-page decryption matching PyWxDump's approach.
// WeChat v3 uses SQLCipher 3: PBKDF2-HMAC-SHA1, 64000 iterations, 4096-byte pages.
// WeChat v4 uses SQLCipher 4: PBKDF2-HMAC-SHA512, 256000 iterations, 4096-byte pages.
// Each page: [encrypted_data] [IV 16 bytes] [HMAC 20/32 bytes] [padding 8/4 bytes] = 4096
// Page 1 is special: [salt 16 bytes] [encrypted_data] [reserved 48 bytes] = 4096
import { createHmac, pbkdf2Sync, createDecipheriv } from 'crypto'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs'
import { join, basename } from 'path'
import { app } from 'electron'

const SQLITE_HEADER = Buffer.from('SQLite format 3\x00')
const PAGE_SIZE = 4096
const KEY_SIZE = 32
const SALT_SIZE = 16

export interface CipherParams {
  hashAlgo: string
  kdfIter: number
  hmacSize: number
  reserve: number
}

export const V3: CipherParams = { hashAlgo: 'sha1', kdfIter: 64000, hmacSize: 20, reserve: 48 }
export const V4_PARAMS: CipherParams = { hashAlgo: 'sha512', kdfIter: 256000, hmacSize: 32, reserve: 48 }

interface WalFrame {
  pageNum: number
  data: Buffer
}

function deriveKey(password: Buffer, salt: Buffer, params: CipherParams): Buffer {
  return pbkdf2Sync(password, salt, params.kdfIter, KEY_SIZE, params.hashAlgo)
}

export function tryDecryptPage1(blist: Buffer, password: Buffer, params: CipherParams): Buffer | null {
  const salt = blist.subarray(0, SALT_SIZE)
  const first = blist.subarray(SALT_SIZE, PAGE_SIZE)
  const encData = first.subarray(0, first.length - params.reserve)
  const reserved = first.subarray(first.length - params.reserve)

  const key = deriveKey(password, salt, params)
  const macSalt = Buffer.from(salt.map((b) => b ^ 58))
  const macKey = pbkdf2Sync(key, macSalt, 2, KEY_SIZE, params.hashAlgo)

  const hmacInput = Buffer.concat([encData, reserved.subarray(0, 16), Buffer.from([1, 0, 0, 0])])
  const computedHmac = createHmac(params.hashAlgo, macKey).update(hmacInput).digest()

  const expectedHmac = reserved.subarray(16, 16 + params.hmacSize)
  if (!computedHmac.equals(expectedHmac)) {
    return null
  }

  const iv = reserved.subarray(0, 16)
  const decipher = createDecipheriv('aes-256-cbc', key, iv)
  decipher.setAutoPadding(false)
  return Buffer.concat([decipher.update(encData), decipher.final(), reserved])
}

function decryptPageNoSalt(pageBuf: Buffer, key: Buffer, params: CipherParams): Buffer {
  const encData = pageBuf.subarray(0, PAGE_SIZE - params.reserve)
  const reserved = pageBuf.subarray(PAGE_SIZE - params.reserve)
  const iv = reserved.subarray(0, 16)
  const decipher = createDecipheriv('aes-256-cbc', key, iv)
  decipher.setAutoPadding(false)
  return Buffer.concat([decipher.update(encData), decipher.final(), reserved])
}

function decryptPage1Data(page1data: Buffer, key: Buffer, params: CipherParams): Buffer {
  const encData = page1data.subarray(0, page1data.length - params.reserve)
  const reserved = page1data.subarray(page1data.length - params.reserve)
  const iv = reserved.subarray(0, 16)
  const decipher = createDecipheriv('aes-256-cbc', key, iv)
  decipher.setAutoPadding(false)
  return Buffer.concat([decipher.update(encData), decipher.final(), reserved])
}

function parseWalFrames(walPath: string): WalFrame[] {
  const walBuf = readFileSync(walPath)
  const frames: WalFrame[] = []
  let offset = 32 // Skip WAL header

  while (offset + 24 <= walBuf.length) {
    const pageNum = walBuf.readUInt32BE(offset)
    const frameDataStart = offset + 24
    const frameDataEnd = frameDataStart + PAGE_SIZE
    if (frameDataEnd > walBuf.length) break

    frames.push({ pageNum, data: walBuf.subarray(frameDataStart, frameDataEnd) })
    offset = frameDataEnd
  }

  return frames
}

function decryptFile(inputPath: string, outputPath: string, keyHex: string): boolean {
  const password = Buffer.from(keyHex, 'hex')
  const blist = readFileSync(inputPath)

  // Already plaintext SQLite — just copy
  if (blist.subarray(0, 16).equals(SQLITE_HEADER)) {
    writeFileSync(outputPath, blist)
    return true
  }

  if (blist.length % PAGE_SIZE !== 0) {
    return false
  }

  // Try v3 params first, then v4
  let firstPageOutput: Buffer | null = null
  let params: CipherParams = V3

  for (const p of [V3, V4_PARAMS]) {
    firstPageOutput = tryDecryptPage1(blist, password, p)
    if (firstPageOutput) {
      params = p
      break
    }
  }

  if (!firstPageOutput) {
    return false
  }

  const salt = blist.subarray(0, SALT_SIZE)
  const key = deriveKey(password, salt, params)

  // Decrypt main DB pages
  const mainPages: Buffer[] = []
  // Page 1: strip salt, decrypt 4080 bytes → 4080 bytes
  mainPages.push(decryptPage1Data(blist.subarray(SALT_SIZE, PAGE_SIZE), key, params))
  // Pages 2+
  for (let offset = PAGE_SIZE; offset < blist.length; offset += PAGE_SIZE) {
    mainPages.push(decryptPageNoSalt(blist.subarray(offset, offset + PAGE_SIZE), key, params))
  }

  // Check for WAL file and merge if present
  const walPath = inputPath + '-wal'
  if (existsSync(walPath)) {
    try {
      const walFrames = parseWalFrames(walPath)
      const walPages: Record<number, Buffer> = {}

      for (const frame of walFrames) {
        if (frame.pageNum === 1) {
          // WAL page 1: [salt(16) | enc_data(4032) | IV(16) | HMAC | pad]
          walPages[1] = decryptPage1Data(frame.data.subarray(SALT_SIZE), key, params)
        } else {
          walPages[frame.pageNum] = decryptPageNoSalt(frame.data, key, params)
        }
      }

      // Merge: main pages + WAL pages (WAL overrides main)
      let maxPage = mainPages.length
      for (const p of Object.keys(walPages).map(Number)) {
        if (p > maxPage) maxPage = p
      }

      const merged: Buffer[] = [SQLITE_HEADER]
      for (let pageNum = 1; pageNum <= maxPage; pageNum++) {
        const pg = walPages[pageNum] || mainPages[pageNum - 1]
        if (pg) merged.push(pg)
      }
      writeFileSync(outputPath, Buffer.concat(merged))
    } catch {
      // If WAL processing fails, fall back to main DB only
      const chunks = [SQLITE_HEADER, ...mainPages]
      writeFileSync(outputPath, Buffer.concat(chunks))
    }
  } else {
    const chunks = [SQLITE_HEADER, ...mainPages]
    writeFileSync(outputPath, Buffer.concat(chunks))
  }

  return true
}

export interface DecryptResult {
  decrypted: string[]
  failed: string[]
}

export function getTempDir(): string {
  const dir = join(app.getPath('temp'), 'wechat-viewer-decrypted')
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
  return dir
}

export function decryptDatabases(dbPaths: string[], keyHex: string, outDir?: string): DecryptResult {
  const targetDir = outDir || getTempDir()
  const decrypted: string[] = []
  const failed: string[] = []

  for (const dbPath of dbPaths) {
    const outPath = join(targetDir, `de_${basename(dbPath)}`)
    if (decryptFile(dbPath, outPath, keyHex)) {
      decrypted.push(outPath)
    } else {
      failed.push(dbPath)
    }
  }

  return { decrypted, failed }
}
