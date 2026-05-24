import { useRef, useMemo } from 'react'
import type { ExportProgress as ExportProgressType } from '../../../../shared/types/export'

interface Props {
  progress: ExportProgressType
  onCancel: () => void
}

function formatDuration(sec: number): string {
  if (sec < 60) return `${Math.round(sec)}s`
  if (sec < 3600) return `${Math.floor(sec / 60)}m ${Math.round(sec % 60)}s`
  return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`
}

export default function ExportProgress({ progress, onCancel }: Props): JSX.Element {
  const startTimeRef = useRef<number>(0)

  const elapsed = useMemo(() => {
    if (startTimeRef.current === 0) startTimeRef.current = Date.now()
    return (Date.now() - startTimeRef.current) / 1000
  }, [progress.current])

  const percentage = progress.total > 0
    ? Math.min(99, Math.round((progress.current / progress.total) * 100))
    : 0

  const rate = elapsed > 0 ? Math.round(progress.current / elapsed) : 0
  const eta = rate > 0 && progress.total > 0
    ? (progress.total - progress.current) / rate
    : 0

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-80 p-6">
        <h3 className="font-medium text-sm mb-4">Exporting chat...</h3>

        <div className="mb-2 bg-gray-200 dark:bg-gray-600 rounded-full h-2 overflow-hidden">
          <div
            className="h-full bg-wechat-green rounded-full transition-all duration-300"
            style={{ width: `${percentage}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
          <span>{progress.current.toLocaleString()} / {progress.total > 0 ? progress.total.toLocaleString() : '?'} messages</span>
          <span>{percentage}%</span>
        </div>
        <div className="flex items-center justify-between text-[10px] text-gray-400 mb-4">
          <span>{rate > 0 ? `${rate} msg/s` : ''}</span>
          <span>{elapsed > 0 ? `elapsed ${formatDuration(elapsed)}` : ''}</span>
          {eta > 0 && <span>~{formatDuration(eta)} left</span>}
        </div>

        <div className="flex justify-end">
          <button
            onClick={onCancel}
            className="px-4 py-1.5 text-sm bg-red-500 text-white rounded hover:bg-red-600 transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
