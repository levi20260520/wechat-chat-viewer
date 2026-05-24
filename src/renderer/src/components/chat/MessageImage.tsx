import { useState, useEffect } from 'react'
import type { MessageDTO } from '../../../../shared/types/message'

interface Props {
  message: MessageDTO
  onClick: (path: string) => void
}

export default function MessageImage({ message, onClick }: Props): JSX.Element {
  const [error, setError] = useState(false)
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const isSelf = message.isSent

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(false)

    window.wechatAPI.getMediaPath(message.id).then((url) => {
      if (cancelled) return
      if (url) {
        setResolvedUrl(url)
      } else {
        setError(true)
      }
      setLoading(false)
    }).catch(() => {
      if (!cancelled) {
        setError(true)
        setLoading(false)
      }
    })

    return () => { cancelled = true }
  }, [message.id])

  if (loading) {
    return (
      <div className="max-w-xs p-3 bg-gray-200 dark:bg-gray-600 rounded-lg text-sm text-gray-500 animate-pulse">
        Loading image...
      </div>
    )
  }

  if (error || !resolvedUrl) {
    return (
      <div className="max-w-xs p-3 bg-gray-200 dark:bg-gray-600 rounded-lg text-sm text-gray-500">
        [Image unavailable]
      </div>
    )
  }

  return (
    <div
      className="max-w-xs cursor-pointer rounded-lg overflow-hidden shadow-sm"
      onClick={() => onClick(resolvedUrl)}
    >
      <img
        src={resolvedUrl}
        alt=""
        className="max-w-full h-auto max-h-60 object-cover"
        onError={() => setError(true)}
        loading="lazy"
      />
    </div>
  )
}
