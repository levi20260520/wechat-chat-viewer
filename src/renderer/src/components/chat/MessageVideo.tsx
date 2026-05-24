import { useState, useEffect } from 'react'
import type { MessageDTO } from '../../../../shared/types/message'

interface Props {
  message: MessageDTO
  isCurrentMatch?: boolean
  onClick: (path: string) => void
}

export default function MessageVideo({ message, isCurrentMatch, onClick }: Props): JSX.Element {
  const [url, setUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    window.wechatAPI.getMediaPath(message.id).then((resolved) => {
      if (cancelled) return
      setUrl(resolved)
      setLoading(false)
    }).catch(() => {
      if (!cancelled) setLoading(false)
    })
    return () => { cancelled = true }
  }, [message.id])

  if (loading) {
    return (
      <div className={`max-w-xs p-3 bg-gray-200 dark:bg-gray-600 rounded-lg text-sm text-gray-500 animate-pulse ${isCurrentMatch ? 'ring-2 ring-orange-400' : ''}`}>
        <div className="flex items-center gap-2">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="23 7 16 12 23 17 23 7" />
            <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
          </svg>
          Loading video...
        </div>
      </div>
    )
  }

  if (url) {
    return (
      <div
        className={`max-w-xs cursor-pointer rounded-lg overflow-hidden shadow-sm relative group ${isCurrentMatch ? 'ring-2 ring-orange-400' : ''}`}
        onClick={() => onClick(url)}
      >
        <video
          src={url}
          className="max-w-full max-h-48 block"
          muted
          preload="metadata"
          onError={(e) => {
            (e.target as HTMLVideoElement).style.display = 'none'
          }}
        />
        <div className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-black/30 transition-colors">
          <div className="w-10 h-10 rounded-full bg-white/90 flex items-center justify-center shadow-lg">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" className="text-gray-700 ml-0.5">
              <polygon points="8 5 19 12 8 19 8 5" />
            </svg>
          </div>
        </div>
      </div>
    )
  }

  // Fallback: generic video placeholder
  return (
    <div className={`max-w-xs p-2 bg-gray-200 dark:bg-gray-600 rounded-lg flex items-center gap-2 text-sm text-gray-500 ${isCurrentMatch ? 'ring-2 ring-orange-400' : ''}`}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <polygon points="23 7 16 12 23 17 23 7" />
        <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
      </svg>
      Video
    </div>
  )
}
