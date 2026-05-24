import { inflateSync } from 'zlib'

/**
 * Attempt to decompress LZ4-compressed data (WeChat v3 format).
 * Falls back to returning data as-is if decompression fails.
 */
function decompressLz4(data: Buffer): Buffer {
  try {
    // WeChat LZ4 data has a 4-byte prefix with decompressed size
    // followed by LZ4 block data
    const decompressedSize = data.readInt32LE(0)
    const lz4Data = data.subarray(4)

    // Use lz4js (pure JS) - require at runtime
    const LZ4 = require('lz4js')
    const output = Buffer.alloc(decompressedSize)
    const actualSize = LZ4.decompressBlock(lz4Data, output, 0, lz4Data.length, 0)
    return output.subarray(0, actualSize)
  } catch {
    return data
  }
}

/**
 * Attempt to decompress Zstd-compressed data (WeChat v4 format).
 * Falls back to returning data as-is if decompression fails.
 */
function decompressZstd(data: Buffer): Buffer {
  try {
    // WeChat Zstd data may have a 1-byte prefix indicating compression type
    const zstdData = data[0] === 0x28 || data[0] === 0xfd ? data.subarray(1) : data
    // Try WASM zstd if available, otherwise return raw
    try {
      const { decompress } = require('@bokuweb/zstd-wasm')
      const result = decompress(zstdData)
      return Buffer.from(result)
    } catch {
      return data
    }
  } catch {
    return data
  }
}

/**
 * Decompress WeChat message content.
 * WeChat v3 uses LZ4, WeChat v4 uses Zstd.
 * For Type=1 (text), content is in StrContent with no compression.
 * For other types, CompressContent may contain compressed data.
 */
export function decompressMessageContent(
  type: number,
  strContent: string | null,
  compressContent: Buffer | null
): string {
  // Text messages (Type=1) are not compressed
  if (type === 1 && strContent) return strContent

  // If CompressContent exists, try to decompress
  if (compressContent && compressContent.length > 0) {
    // Try Zstd first (v4), then LZ4 (v3)
    let decompressed = decompressZstd(compressContent)
    if (decompressed.length === compressContent.length || decompressed.equals(compressContent)) {
      decompressed = decompressLz4(compressContent)
    }

    // Check if the result looks like valid UTF-8
    try {
      const text = decompressed.toString('utf-8')
      if (text.length > 0) return text
    } catch {
      // Not valid UTF-8
    }
  }

  return strContent || ''
}

/**
 * Decompress for types that store structured content (XML, etc.)
 */
export function decompressStructuredContent(compressContent: Buffer | null): Buffer | null {
  if (!compressContent || compressContent.length === 0) return null

  let decompressed = decompressZstd(compressContent)
  if (decompressed.length === compressContent.length) {
    decompressed = decompressLz4(compressContent)
  }

  return decompressed
}
