import { useState, useEffect, useRef, useCallback } from 'react'
import type { MessageDTO } from '../../../../shared/types/message'

interface Props {
  message: MessageDTO
  isCurrentMatch?: boolean
}

function parseVoiceDuration(content: string): number | null {
  if (!content) return null
  const lenMatch = content.match(/(?:voicelength|length)\s*=\s*["'](\d+)["']/i)
  if (lenMatch) {
    const ms = parseInt(lenMatch[1], 10)
    return Math.round(ms / 1000)
  }
  return null
}

function formatVoiceDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}"`
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}'${s.toString().padStart(2, '0')}"`
}

export default function MessageVoice({ message, isCurrentMatch }: Props): JSX.Element {
  const [url, setUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const [audioError, setAudioError] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  const duration = parseVoiceDuration(message.content)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setAudioError(false)
    window.wechatAPI.getMediaPath(message.id).then((resolved) => {
      if (cancelled) return
      setUrl(resolved)
      setLoading(false)
    }).catch(() => {
      if (!cancelled) setLoading(false)
    })
    return () => {
      cancelled = true
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
    }
  }, [message.id])

  const handlePlayPause = useCallback(() => {
    if (playing) {
      audioRef.current?.pause()
      setPlaying(false)
      return
    }

    if (!url) return

    const audio = audioRef.current ?? new Audio(url)
    audioRef.current = audio

    audio.onerror = () => {
      setAudioError(true)
      setPlaying(false)
      audioRef.current = null
    }

    audio.ontimeupdate = () => {
      if (audio.duration) {
        setProgress(audio.currentTime / audio.duration)
      }
    }

    audio.onended = () => {
      setPlaying(false)
      setProgress(0)
      audioRef.current = null
    }

    audio.play().catch(() => {
      setAudioError(true)
      setPlaying(false)
      audioRef.current = null
    })
    setPlaying(true)
  }, [url, playing])

  const handleSeek = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation()
    const audio = audioRef.current
    if (!audio || !audio.duration) return
    const rect = e.currentTarget.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    audio.currentTime = ratio * audio.duration
    setProgress(ratio)
  }, [])

  if (loading) {
    return (
      <div className={`max-w-xs p-2 bg-gray-200 dark:bg-gray-600 rounded-lg flex items-center gap-2 text-sm text-gray-500 animate-pulse ${isCurrentMatch ? 'ring-2 ring-orange-400' : ''}`}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0">
          <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <line x1="12" y1="19" x2="12" y2="23" />
          <line x1="8" y1="23" x2="16" y2="23" />
        </svg>
        <span>Loading...</span>
      </div>
    )
  }

  // Audio playback
  if (url && !audioError) {
    return (
      <div
        className={`max-w-xs p-2 bg-gray-200 dark:bg-gray-600 rounded-lg flex items-center gap-2 text-sm ${
          isCurrentMatch ? 'ring-2 ring-orange-400' : ''
        }`}
      >
        <button
          onClick={(e) => { e.stopPropagation(); handlePlayPause() }}
          className="shrink-0 text-gray-600 dark:text-gray-300 hover:text-wechat-green transition-colors"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            {playing ? (
              <>
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </>
            ) : (
              <>
                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                <line x1="12" y1="19" x2="12" y2="23" />
                <line x1="8" y1="23" x2="16" y2="23" />
              </>
            )}
          </svg>
        </button>
        <div className="flex-1 min-w-0">
          {playing || progress > 0 ? (
            <div
              className="h-2 bg-gray-300 dark:bg-gray-500 rounded-full overflow-hidden cursor-pointer hover:h-3 transition-all"
              onClick={handleSeek}
            >
              <div
                className="h-full bg-wechat-green rounded-full transition-all duration-200"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
          ) : (
            <span className="text-gray-600 dark:text-gray-300">{duration ? formatVoiceDuration(duration) : 'Voice'}</span>
          )}
        </div>
        {duration && (
          <span className="text-[10px] text-gray-400 shrink-0">
            {playing
              ? formatVoiceDuration(Math.round((audioRef.current?.duration || duration) * progress))
              : formatVoiceDuration(duration)}
          </span>
        )}
      </div>
    )
  }

  // Fallback: static voice display
  return (
    <div className={`max-w-xs p-2 bg-gray-200 dark:bg-gray-600 rounded-lg flex items-center gap-2 text-sm text-gray-500 ${isCurrentMatch ? 'ring-2 ring-orange-400' : ''}`}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0">
        <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
        <line x1="12" y1="19" x2="12" y2="23" />
        <line x1="8" y1="23" x2="16" y2="23" />
      </svg>
      <span>{duration ? formatVoiceDuration(duration) : 'Voice'}</span>
    </div>
  )
}
