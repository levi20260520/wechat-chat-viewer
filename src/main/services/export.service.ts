import { writeFileSync, appendFileSync, unlinkSync } from 'fs'
import type Database from 'better-sqlite3-multiple-ciphers'
import type { ExportFormat, ExportResult, ExportProgress } from '../../shared/types/export'
import { queryMessages, type RawMessageRow } from '../database/msg-repository'
import { decompressMessageContent } from '../utils/decompress'

interface ExportJob {
  cancelled: boolean
  outputPath: string
}

const activeJobs = new Map<string, ExportJob>()

export function cancelExportJob(jobId: string): boolean {
  const job = activeJobs.get(jobId)
  if (!job) return false
  job.cancelled = true
  return true
}

export async function exportChatToFile(
  db: Database.Database,
  talkerId: number,
  format: ExportFormat,
  outputPath: string,
  timeRange?: [number, number],
  messageTypes?: number[],
  messageIds?: string[],
  onProgress?: (progress: ExportProgress) => void
): Promise<ExportResult> {
  const jobId = `${talkerId}_${Date.now()}`
  const job: ExportJob = { cancelled: false, outputPath }
  activeJobs.set(jobId, job)

  const BATCH_SIZE = 500
  let offset = 0
  let totalExported = 0
  let hasMore = true
  let headerWritten = false

  // Get total message count for progress estimation
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM MSG WHERE TalkerId = ?').get(talkerId) as { cnt: number } | undefined
  const totalMessages = countRow?.cnt || 0

  try {
    if (format === 'html') {
      writeFileSync(outputPath, getHtmlHeader(talkerId), 'utf-8')
    } else if (format === 'json') {
      writeFileSync(outputPath, '[\n', 'utf-8')
    } else {
      writeFileSync(outputPath, '', 'utf-8')
    }

    while (hasMore) {
      if (job.cancelled) {
        try { unlinkSync(outputPath) } catch { /* ignore */ }
        return { success: false, filePath: 'Export cancelled' }
      }

      const rows = queryMessages(db, talkerId, BATCH_SIZE, offset)

      if (rows.length === 0) break

      let filtered = rows

      if (timeRange) {
        const [start, end] = timeRange
        filtered = filtered.filter((r) => r.CreateTime >= start && r.CreateTime <= end)
      }

      if (messageTypes && messageTypes.length > 0) {
        filtered = filtered.filter((r) => messageTypes.includes(r.Type))
      }

      if (messageIds && messageIds.length > 0) {
        const idSet = new Set(messageIds.map((id) => parseInt(id.replace('local_', ''), 10)))
        filtered = filtered.filter((r) => idSet.has(r.local_id))
      }

      if (filtered.length > 0) {
        const content = formatRows(filtered, format, !headerWritten)
        appendFileSync(outputPath, content, 'utf-8')
        totalExported += filtered.length
        headerWritten = true
      }

      offset += BATCH_SIZE
      hasMore = rows.length >= BATCH_SIZE

      if (onProgress) {
        onProgress({ current: totalExported, total: totalMessages, sessionId: String(talkerId), jobId })
      }
    }

    if (!job.cancelled && format === 'html') {
      appendFileSync(outputPath, getHtmlFooter(), 'utf-8')
    } else if (!job.cancelled && format === 'json') {
      // Remove trailing comma + newline from last batch, add closing bracket
      appendFileSync(outputPath, '\n]', 'utf-8')
    }

    return { success: true, filePath: outputPath }
  } finally {
    activeJobs.delete(jobId)
  }
}

function formatRows(rows: RawMessageRow[], format: ExportFormat, includeHeader: boolean): string {
  switch (format) {
    case 'txt':
      return formatAsTxt(rows)
    case 'csv':
      return formatAsCsv(rows, includeHeader)
    case 'html':
      return formatAsHtml(rows)
    case 'md':
      return formatAsMd(rows)
    case 'json':
      return formatAsJson(rows)
    default:
      return ''
  }
}

function formatAsTxt(rows: RawMessageRow[]): string {
  return rows
    .map((r) => {
      const timestamp = new Date(r.CreateTime * 1000).toISOString()
      const isSent = r.IsSender === 1 ? '[Me]' : '[Other]'
      const content = decompressMessageContent(r.Type, r.StrContent, r.CompressContent)
      const display = content || r.DisplayContent || getTypeLabel(r.Type)
      return `[${timestamp}] ${isSent} ${display}`
    })
    .join('\n') + '\n'
}

function formatAsCsv(rows: RawMessageRow[], includeHeader: boolean): string {
  const header = includeHeader ? 'local_id,server_id,type,sub_type,is_sent,timestamp,content\n' : ''
  const body = rows
    .map((r) => {
      const content = (decompressMessageContent(r.Type, r.StrContent, r.CompressContent) || '')
        .replace(/"/g, '""')
      return `${r.local_id},"${r.MsgSvrID || ''}",${r.Type},${r.SubType || ''},${r.IsSender},${r.CreateTime},"${content}"`
    })
    .join('\n')
  return header + body + '\n'
}

function formatAsHtml(rows: RawMessageRow[]): string {
  return rows
    .map((r) => {
      const timestamp = new Date(r.CreateTime * 1000).toLocaleString()
      const isSent = r.IsSender === 1
      const content = decompressMessageContent(r.Type, r.StrContent, r.CompressContent)
      const display = content || r.DisplayContent || getTypeLabel(r.Type)
      const cssClass = isSent ? 'msg-sent' : 'msg-received'
      return `<div class="msg ${cssClass}"><span class="time">${timestamp}</span><span class="content">${escapeHtml(display)}</span></div>`
    })
    .join('\n')
}

function formatAsMd(rows: RawMessageRow[]): string {
  return rows
    .map((r) => {
      const timestamp = new Date(r.CreateTime * 1000).toISOString().replace('T', ' ').slice(0, 19)
      const sender = r.IsSender === 1 ? '**Me**' : '**Other**'
      const content = decompressMessageContent(r.Type, r.StrContent, r.CompressContent)
      const display = content || r.DisplayContent || getTypeLabel(r.Type)
      return `- \`${timestamp}\` ${sender}: ${escapeMd(display)}`
    })
    .join('\n') + '\n'
}

function formatAsJson(rows: RawMessageRow[]): string {
  return rows
    .map((r) => {
      const content = decompressMessageContent(r.Type, r.StrContent, r.CompressContent)
      const obj = {
        local_id: r.local_id,
        server_id: r.MsgSvrID || '',
        type: r.Type,
        sub_type: r.SubType || null,
        is_sent: r.IsSender === 1,
        timestamp: r.CreateTime,
        content: content || '',
        display_content: r.DisplayContent || null
      }
      return '  ' + JSON.stringify(obj) + ',\n'
    })
    .join('')
}

function escapeMd(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/`/g, '\\`')
    .replace(/\*/g, '\\*')
    .replace(/_/g, '\\_')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function getHtmlHeader(talkerId: number): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<title>Chat Export - ${talkerId}</title>
<style>
body { font-family: -apple-system, 'Microsoft YaHei', sans-serif; max-width: 800px; margin: 0 auto; padding: 20px; background: #f5f5f5; }
.msg { margin: 10px 0; padding: 8px 12px; border-radius: 8px; }
.msg-sent { background: #95EC69; margin-left: 60px; }
.msg-received { background: #fff; margin-right: 60px; }
.time { display: block; font-size: 11px; color: #888; margin-bottom: 2px; }
.content { font-size: 14px; }
</style>
</head>
<body>
`
}

function getHtmlFooter(): string {
  return '</body></html>'
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function getTypeLabel(type: number): string {
  switch (type) {
    case 3: return '[Image]'
    case 34: return '[Voice]'
    case 43: return '[Video]'
    case 47: return '[Emoji]'
    case 49: return '[File/Link]'
    case 10000: return '[System]'
    default: return '[Unknown]'
  }
}
