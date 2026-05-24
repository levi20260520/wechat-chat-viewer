import { useMemo } from 'react'
import type { MessageDTO } from '../../../../shared/types/message'
import { useContactStore } from '../../stores/contact-store'

interface Props {
  results: MessageDTO[]
  loading: boolean
  query: string
  onClose: () => void
  onSelectMessage: (sessionId: string, messageId: string) => void
}

function highlightText(text: string, query: string): (string | { text: string; match: boolean })[] {
  if (!query) return [{ text, match: false }]
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const regex = new RegExp(`(${escaped})`, 'gi')
  const parts: (string | { text: string; match: boolean })[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ text: text.slice(lastIndex, match.index), match: false })
    }
    parts.push({ text: match[0], match: true })
    lastIndex = regex.lastIndex
  }
  if (lastIndex < text.length) {
    parts.push({ text: text.slice(lastIndex), match: false })
  }

  return parts.length > 0 ? parts : [{ text, match: false }]
}

export default function SearchResults({
  results,
  loading,
  query,
  onClose,
  onSelectMessage
}: Props): JSX.Element {
  const sessions = useContactStore((s) => s.sessions)

  const sessionNames = useMemo(() => {
    const map = new Map<string, string>()
    for (const s of sessions) {
      map.set(s.id, s.displayName)
    }
    return map
  }, [sessions])

  const getSessionName = (talkerId: number): string => {
    return sessionNames.get(String(talkerId)) || ''
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-white dark:bg-gray-800">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-700">
        <h3 className="font-medium text-sm">
          Search Results {results.length > 0 && `(${results.length})`}
        </h3>
        <button
          onClick={onClose}
          className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
          </svg>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="p-4 text-center text-sm text-gray-400">Searching...</div>
        ) : results.length === 0 ? (
          <div className="p-4 text-center text-sm text-gray-400">No results</div>
        ) : (
          results.map((msg) => {
            const sessionName = getSessionName(msg.talkerId)
            const content = msg.content || msg.displayText || ''
            return (
              <button
                key={msg.id}
                onClick={() => onSelectMessage(String(msg.talkerId), msg.id)}
                className="w-full text-left px-4 py-2.5 border-b border-gray-100 dark:border-gray-700
                  hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
              >
                <div className="flex items-center gap-2 mb-0.5">
                  {sessionName && (
                    <span className="text-xs font-medium text-wechat-green truncate max-w-[150px]">
                      {sessionName}
                    </span>
                  )}
                  <span className="text-xs text-gray-400">
                    {new Date(msg.timestamp * 1000).toLocaleString()}
                  </span>
                </div>
                <div className="text-sm line-clamp-2">
                  {highlightText(content, query).map((part, i) =>
                    typeof part === 'string' ? (
                      <span key={i}>{part}</span>
                    ) : part.match ? (
                      <mark key={i} className="bg-yellow-200 dark:bg-yellow-800 rounded px-0.5">
                        {part.text}
                      </mark>
                    ) : (
                      <span key={i}>{part.text}</span>
                    )
                  )}
                </div>
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}
