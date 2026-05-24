export type ExportFormat = 'txt' | 'csv' | 'html' | 'md' | 'json'

export interface ExportOptions {
  sessionId: string
  format: ExportFormat
  outputPath: string
  timeRange?: [number, number]
  messageTypes?: number[]
  messageIds?: string[]
}

export interface ExportResult {
  success: boolean
  filePath: string
}

export interface ExportProgress {
  current: number
  total: number
  sessionId: string
  jobId: string
}
