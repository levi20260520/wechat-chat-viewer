import { useState } from 'react'
import type { MessageDTO } from '../../../../shared/types/message'
import { getSenderColor, getSenderAvatarBg } from '../../utils/sender-color'

const TRUNCATE_LENGTH = 500

interface Props {
  message: MessageDTO
  highlight?: string
  isCurrentMatch?: boolean
  compact?: boolean
  onSenderClick?: (senderName: string) => void
  wordWrap?: boolean
}

type TextSegment = { text: string; type: 'text' | 'url' | 'email' | 'phone' | 'match' }

const URL_REGEX = /(https?:\/\/[^\s<>"{}|\\^`[\]]+)/gi
const EMAIL_REGEX = /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g
const PHONE_REGEX = /(1[3-9]\d{9})/g

function formatRelativeTime(timestamp: number): string {
  const now = Date.now()
  const diff = now - timestamp * 1000
  if (diff < 60000) return 'Just now'
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
  return new Date(timestamp * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function parseText(text: string, query?: string): TextSegment[] {
  // Build patterns in priority order: URL > Email > Phone > search match
  const patterns: { regex: RegExp; type: TextSegment['type'] }[] = [
    { regex: URL_REGEX, type: 'url' },
    { regex: EMAIL_REGEX, type: 'email' },
    { regex: PHONE_REGEX, type: 'phone' }
  ]

  if (query && query.trim()) {
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    patterns.push({ regex: new RegExp(`(${escaped})`, 'gi'), type: 'match' })
  }

  if (patterns.length === 0) return [{ text, type: 'text' }]

  // Find all matches across all patterns
  interface Match { index: number; end: number; text: string; type: TextSegment['type'] }
  const allMatches: Match[] = []

  for (const { regex, type } of patterns) {
    regex.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = regex.exec(text)) !== null) {
      allMatches.push({ index: m.index, end: m.index + m[0].length, text: m[0], type })
    }
  }

  // Sort by position, prefer higher priority when overlapping (URL > Email > Phone > match)
  const PRIORITY: Record<string, number> = { url: 3, email: 2, phone: 1, match: 0 }
  allMatches.sort((a, b) => a.index - b.index || PRIORITY[b.type] - PRIORITY[a.type])

  // Remove overlapping matches (higher priority wins)
  const filtered: Match[] = []
  for (const match of allMatches) {
    const overlaps = filtered.some((f) => f.index < match.end && match.index < f.end)
    if (!overlaps) {
      filtered.push(match)
    }
  }

  // Build segments
  const segments: TextSegment[] = []
  let pos = 0
  for (const match of filtered) {
    if (match.index > pos) {
      segments.push({ text: text.slice(pos, match.index), type: 'text' })
    }
    segments.push({ text: match.text, type: match.type })
    pos = match.end
  }
  if (pos < text.length) {
    segments.push({ text: text.slice(pos), type: 'text' })
  }

  return segments.length > 0 ? segments : [{ text, type: 'text' }]
}

export default function MessageText({ message, highlight, isCurrentMatch, compact, onSenderClick, wordWrap }: Props): JSX.Element {
  const isSelf = message.isSent
  const bubbleColor = isSelf
    ? 'bg-wechat-bubble-self dark:bg-wechat-bubble-self-dark'
    : 'bg-wechat-bubble-other dark:bg-wechat-bubble-other-dark'

  const timestamp = formatRelativeTime(message.timestamp)
  const fullTimestamp = new Date(message.timestamp * 1000).toLocaleString()

  const rawText = message.content || message.displayText || ''
  const isLong = rawText.length > TRUNCATE_LENGTH
  const [expanded, setExpanded] = useState(false)

  const text = isLong && !expanded ? rawText.slice(0, TRUNCATE_LENGTH) + '…' : rawText
  const segments = parseText(text, highlight)

  return (
    <div className={`px-3 py-2 rounded-lg ${bubbleColor} shadow-sm ${
      isCurrentMatch ? 'ring-2 ring-orange-400' : ''
    }`}>
      {message.isGroupMessage && !isSelf && !compact && (
        <div className="flex items-center gap-1.5 mb-1">
          {onSenderClick ? (
            <button
              onClick={(e) => { e.stopPropagation(); onSenderClick(message.senderName) }}
              className="flex items-center gap-1.5 hover:opacity-80 transition-opacity cursor-pointer"
              title={`Filter by ${message.senderName}`}
            >
              <span
                className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-semibold text-white shrink-0"
                style={{ backgroundColor: getSenderAvatarBg(message.senderName) }}
              >
                {message.senderName.charAt(0).toUpperCase()}
              </span>
              <span className={`text-xs font-medium ${getSenderColor(message.senderName)}`}>{message.senderName}</span>
            </button>
          ) : (
            <>
              <span
                className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-semibold text-white shrink-0"
                style={{ backgroundColor: getSenderAvatarBg(message.senderName) }}
              >
                {message.senderName.charAt(0).toUpperCase()}
              </span>
              <span className={`text-xs font-medium ${getSenderColor(message.senderName)}`}>{message.senderName}</span>
            </>
          )}
        </div>
      )}
      <div className={`text-sm break-words select-text ${wordWrap !== false ? 'whitespace-pre-wrap' : 'whitespace-pre overflow-x-auto'}`}>
        {segments.map((seg, i) => {
          if (seg.type === 'url') {
            return (
              <a
                key={i}
                href={seg.text}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="text-blue-500 underline hover:text-blue-600"
              >
                {seg.text}
              </a>
            )
          }
          if (seg.type === 'email') {
            return (
              <a
                key={i}
                href={`mailto:${seg.text}`}
                onClick={(e) => e.stopPropagation()}
                className="text-blue-500 underline hover:text-blue-600"
              >
                {seg.text}
              </a>
            )
          }
          if (seg.type === 'phone') {
            return (
              <a
                key={i}
                href={`tel:${seg.text}`}
                onClick={(e) => e.stopPropagation()}
                className="text-blue-500 underline hover:text-blue-600"
              >
                {seg.text}
              </a>
            )
          }
          if (seg.type === 'match') {
            return (
              <mark key={i} className="bg-yellow-200 dark:bg-yellow-800 rounded px-0.5">
                {seg.text}
              </mark>
            )
          }
          return <span key={i}>{seg.text}</span>
        })}
        {isLong && (
          <button
            onClick={(e) => { e.stopPropagation(); setExpanded(!expanded) }}
            className="text-wechat-green text-xs hover:underline ml-1 font-medium"
          >
            {expanded ? 'Show less' : `Show more (${(rawText.length - TRUNCATE_LENGTH).toLocaleString()} chars)`}
          </button>
        )}
      </div>
      <div
        className="text-[10px] text-gray-400 mt-1 text-right flex items-center justify-end gap-1"
        title={fullTimestamp}
      >
        {isSelf && message.status >= 2 && (
          <span className={`inline-flex ${message.status >= 4 ? 'text-wechat-green' : 'text-gray-400'}`}>
            <svg width="14" height="10" viewBox="0 0 14 10" fill="none" stroke="currentColor" strokeWidth="1.5">
              <polyline points="1 5 4.5 8.5 13 1" />
            </svg>
            {message.status >= 4 && (
              <svg width="14" height="10" viewBox="0 0 14 10" fill="none" stroke="currentColor" strokeWidth="1.5" className="-ml-2">
                <polyline points="1 5 4.5 8.5 13 1" />
              </svg>
            )}
          </span>
        )}
        {timestamp}
      </div>
    </div>
  )
}
