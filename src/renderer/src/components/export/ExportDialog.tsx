import { useState } from 'react'
import type { ExportFormat } from '../../../../shared/types/export'

const LAST_FORMAT_KEY = 'wechat-viewer-last-export-format'

function loadLastFormat(): ExportFormat {
  try {
    const saved = localStorage.getItem(LAST_FORMAT_KEY)
    if (saved && ['html', 'csv', 'txt', 'md', 'json'].includes(saved)) {
      return saved as ExportFormat
    }
  } catch { /* ignore */ }
  return 'html'
}

function saveLastFormat(format: ExportFormat): void {
  try { localStorage.setItem(LAST_FORMAT_KEY, format) } catch { /* ignore */ }
}

const FORMAT_LABELS: Record<ExportFormat, string> = {
  html: 'HTML',
  csv: 'CSV',
  txt: 'TXT',
  md: 'Markdown',
  json: 'JSON'
}

const MESSAGE_TYPE_OPTIONS = [
  { value: 1, label: 'Text' },
  { value: 3, label: 'Image' },
  { value: 34, label: 'Voice' },
  { value: 42, label: 'Contact Card' },
  { value: 43, label: 'Video' },
  { value: 47, label: 'Emoji' },
  { value: 48, label: 'Location' },
  { value: 49, label: 'File/Link' },
  { value: 10000, label: 'System' }
]

interface Props {
  sessionId: string
  onClose: () => void
  onExport: (format: ExportFormat, outputPath: string, timeRange?: [number, number], messageTypes?: number[], messageIds?: string[]) => void
  messageIds?: string[]
  initialTimeRange?: [number, number]
  initialMessageTypes?: number[]
}

function tsToDateStr(ts: number): string {
  const d = new Date(ts * 1000)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export default function ExportDialog({ sessionId, onClose, onExport, messageIds, initialTimeRange, initialMessageTypes }: Props): JSX.Element {
  const [format, setFormat] = useState<ExportFormat>(loadLastFormat)
  const [outputPath, setOutputPath] = useState('')
  const [useTimeRange, setUseTimeRange] = useState(initialTimeRange ? true : false)
  const [startDate, setStartDate] = useState(initialTimeRange ? tsToDateStr(initialTimeRange[0]) : '')
  const [endDate, setEndDate] = useState(initialTimeRange ? tsToDateStr(initialTimeRange[1]) : '')
  const [selectedTypes, setSelectedTypes] = useState<number[]>(initialMessageTypes || [])
  const [showAdvanced, setShowAdvanced] = useState(!!(initialTimeRange || (initialMessageTypes && initialMessageTypes.length > 0)))

  const handleSelectPath = async (): Promise<void> => {
    const result = await window.wechatAPI.showSaveDialog({
      defaultName: `chat_export_${sessionId}_${Date.now()}.${format}`,
      filters: [
        { name: FORMAT_LABELS[format], extensions: [format] }
      ]
    })
    if (!result.cancelled && result.filePath) {
      setOutputPath(result.filePath)
    }
  }

  const toggleType = (type: number) => {
    setSelectedTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    )
  }

  const handleExport = (): void => {
    const path = outputPath || `chat_export_${sessionId}_${Date.now()}.${format}`

    let timeRange: [number, number] | undefined
    if (useTimeRange && startDate && endDate) {
      timeRange = [
        Math.floor(new Date(startDate).getTime() / 1000),
        Math.floor(new Date(endDate).getTime() / 1000) + 86399
      ]
    }

    const messageTypes = selectedTypes.length > 0 ? selectedTypes : undefined

    onExport(format, path, timeRange, messageTypes, messageIds)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-96 p-6 max-h-[80vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-medium text-lg">Export Chat</h3>
          <button
            onClick={onClose}
            className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
            </svg>
          </button>
        </div>

        <div className="mb-4">
          <label className="block text-sm font-medium mb-2">Format</label>
          <div className="flex gap-2">
            {(Object.keys(FORMAT_LABELS) as ExportFormat[]).map((f) => (
              <button
                key={f}
                onClick={() => { setFormat(f); saveLastFormat(f) }}
                className={`px-4 py-2 rounded text-sm font-medium transition-colors ${
                  format === f
                    ? 'bg-wechat-green text-white'
                    : 'bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
              >
                {FORMAT_LABELS[f]}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-4">
          <label className="block text-sm font-medium mb-2">Output Path</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={outputPath}
              onChange={(e) => setOutputPath(e.target.value)}
              placeholder="Select output path..."
              className="flex-1 px-3 py-2 text-sm bg-gray-100 dark:bg-gray-700 rounded border-none outline-none
                focus:ring-1 focus:ring-wechat-green"
            />
            <button
              onClick={handleSelectPath}
              className="px-3 py-2 text-sm bg-gray-200 dark:bg-gray-600 rounded hover:bg-gray-300 dark:hover:bg-gray-500"
            >
              Browse
            </button>
          </div>
        </div>

        {/* Advanced filters */}
        <button
          onClick={() => setShowAdvanced(!showAdvanced)}
          className="text-xs text-wechat-green hover:underline mb-3"
        >
          {showAdvanced ? 'Hide' : 'Show'} advanced filters
        </button>

        {showAdvanced && (
          <div className="space-y-4 mb-4">
            {/* Time range */}
            <div>
              <label className="flex items-center gap-2 text-sm font-medium mb-2">
                <input
                  type="checkbox"
                  checked={useTimeRange}
                  onChange={(e) => setUseTimeRange(e.target.checked)}
                  className="rounded"
                />
                Time Range
              </label>
              {useTimeRange && (
                <div className="flex gap-2 ml-6">
                  <div className="flex-1">
                    <span className="text-xs text-gray-400">From</span>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full mt-1 px-2 py-1.5 text-xs bg-gray-100 dark:bg-gray-700 rounded border-none outline-none
                        focus:ring-1 focus:ring-wechat-green"
                    />
                  </div>
                  <div className="flex-1">
                    <span className="text-xs text-gray-400">To</span>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full mt-1 px-2 py-1.5 text-xs bg-gray-100 dark:bg-gray-700 rounded border-none outline-none
                        focus:ring-1 focus:ring-wechat-green"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Message types */}
            <div>
              <span className="block text-sm font-medium mb-2">Message Types {selectedTypes.length > 0 && `(${selectedTypes.length})`}</span>
              <div className="grid grid-cols-2 gap-1.5">
                {MESSAGE_TYPE_OPTIONS.map((opt) => (
                  <label
                    key={opt.value}
                    className={`flex items-center gap-1.5 px-2 py-1 rounded text-xs cursor-pointer transition-colors ${
                      selectedTypes.includes(opt.value)
                        ? 'bg-wechat-green/10 text-wechat-green'
                        : 'hover:bg-gray-100 dark:hover:bg-gray-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedTypes.includes(opt.value)}
                      onChange={() => toggleType(opt.value)}
                      className="sr-only"
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
              {selectedTypes.length > 0 && (
                <button
                  onClick={() => setSelectedTypes([])}
                  className="text-xs text-gray-400 hover:text-gray-600 mt-1"
                >
                  Clear all
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm rounded hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            Cancel
          </button>
          <button
            onClick={handleExport}
            className="px-4 py-2 text-sm bg-wechat-green text-white rounded hover:bg-wechat-green-dark"
          >
            Export
          </button>
        </div>
      </div>
    </div>
  )
}
