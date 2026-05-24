import { useState, useEffect } from 'react'
import type { MessageDTO } from '../../../../shared/types/message'

interface Props {
  message: MessageDTO
  isCurrentMatch?: boolean
}

export default function MessageSticker({ message, isCurrentMatch }: Props): JSX.Element {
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
      <div className={`w-16 h-16 bg-gray-200 dark:bg-gray-600 rounded-lg animate-pulse ${isCurrentMatch ? 'ring-2 ring-orange-400' : ''}`} />
    )
  }

  if (url) {
    return (
      <img
        src={url}
        alt="Sticker"
        className={`w-20 h-20 object-contain ${isCurrentMatch ? 'ring-2 ring-orange-400 rounded-lg' : ''}`}
        onError={(e) => {
          (e.target as HTMLImageElement).style.display = 'none'
        }}
      />
    )
  }

  // Fallback: generic sticker icon
  return (
    <div className={`w-16 h-16 bg-gray-200 dark:bg-gray-600 rounded-lg flex items-center justify-center ${isCurrentMatch ? 'ring-2 ring-orange-400' : ''}`}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-gray-400">
        <circle cx="12" cy="12" r="10" />
        <path d="M8 14s1.5 2 4 2 4-2 4-2" />
        <line x1="9" y1="9" x2="9.01" y2="9" />
        <line x1="15" y1="9" x2="15.01" y2="9" />
      </svg>
    </div>
  )
}
