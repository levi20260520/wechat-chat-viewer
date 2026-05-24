import { useMemo } from 'react'
import type { MessageDTO } from '../../../../shared/types/message'
import { parseXmlContent } from '../../../../shared/utils/message-parser'
import { getSenderColor, getSenderAvatarBg } from '../../utils/sender-color'

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

function formatRelativeTime(timestamp: number): string {
  const now = Date.now()
  const diff = now - timestamp * 1000
  if (diff < 60000) return 'Just now'
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
  return new Date(timestamp * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

interface Props {
  message: MessageDTO
  highlight?: string
  isCurrentMatch?: boolean
  compact?: boolean
  onSenderClick?: (senderName: string) => void
}

interface FileTypeInfo {
  icon: JSX.Element
  color: string
  bg: string
}

function getFileTypeInfo(ext: string): FileTypeInfo {
  const image = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico']
  const video = ['mp4', 'avi', 'mov', 'mkv', 'wmv', 'flv', 'webm', 'm4v']
  const audio = ['mp3', 'wav', 'aac', 'ogg', 'flac', 'wma', 'm4a']
  const doc = ['doc', 'docx', 'pdf', 'txt', 'rtf', 'odt']
  const sheet = ['xls', 'xlsx', 'csv', 'ods']
  const slides = ['ppt', 'pptx', 'odp']
  const archive = ['zip', 'rar', '7z', 'tar', 'gz', 'bz2']
  const code = ['js', 'ts', 'py', 'java', 'c', 'cpp', 'h', 'html', 'css', 'json', 'xml', 'yaml', 'go', 'rs', 'rb', 'swift']

  if (image.includes(ext)) {
    return {
      icon: <><rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></>,
      color: '#3B82F6', bg: 'rgba(59,130,246,0.12)'
    }
  }
  if (video.includes(ext)) {
    return {
      icon: <><polygon points="23 7 16 12 23 17 23 7" /><rect x="1" y="5" width="15" height="14" rx="2" ry="2" /></>,
      color: '#EF4444', bg: 'rgba(239,68,68,0.12)'
    }
  }
  if (audio.includes(ext)) {
    return {
      icon: <><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></>,
      color: '#8B5CF6', bg: 'rgba(139,92,246,0.12)'
    }
  }
  if (doc.includes(ext)) {
    return {
      icon: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></>,
      color: '#3B82F6', bg: 'rgba(59,130,246,0.12)'
    }
  }
  if (sheet.includes(ext)) {
    return {
      icon: <><rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><line x1="3" y1="9" x2="21" y2="9" /><line x1="3" y1="15" x2="21" y2="15" /><line x1="9" y1="3" x2="9" y2="21" /></>,
      color: '#10B981', bg: 'rgba(16,185,129,0.12)'
    }
  }
  if (slides.includes(ext)) {
    return {
      icon: <><rect x="2" y="4" width="20" height="16" rx="2" ry="2" /><line x1="8" y1="2" x2="16" y2="2" /><line x1="12" y1="16" x2="12" y2="22" /></>,
      color: '#F59E0B', bg: 'rgba(245,158,11,0.12)'
    }
  }
  if (archive.includes(ext)) {
    return {
      icon: <><path d="M21 8v13H3V8" /><path d="M1 3h22v5H1z" /><path d="M10 12h4" /></>,
      color: '#6B7280', bg: 'rgba(107,114,128,0.12)'
    }
  }
  if (code.includes(ext)) {
    return {
      icon: <><polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" /></>,
      color: '#EC4899', bg: 'rgba(236,72,153,0.12)'
    }
  }
  // Generic file
  return {
    icon: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></>,
    color: '#F59E0B', bg: 'rgba(245,158,11,0.12)'
  }
}

export default function MessageFileLink({ message, isCurrentMatch, compact, onSenderClick }: Props): JSX.Element {
  const isSelf = message.isSent
  const bubbleColor = isSelf
    ? 'bg-wechat-bubble-self dark:bg-wechat-bubble-self-dark'
    : 'bg-wechat-bubble-other dark:bg-wechat-bubble-other-dark'

  const timestamp = formatRelativeTime(message.timestamp)
  const fullTimestamp = new Date(message.timestamp * 1000).toLocaleString()

  const parsed = useMemo(() => {
    const content = message.content || message.formattedContent || ''
    if (content.startsWith('<')) {
      return parseXmlContent(content)
    }
    return null
  }, [message.content, message.formattedContent])

  const subType = message.subType

  const renderCard = () => {
    // Link share (subType 5)
    if (subType === 5 && parsed) {
      const showThumb = parsed.thumburl && parsed.thumburl.startsWith('http')
      return (
        <div className="border border-gray-200 dark:border-gray-600 rounded-md overflow-hidden bg-white dark:bg-gray-700">
          {showThumb && (
            <div className="h-36 bg-gray-100 dark:bg-gray-600 overflow-hidden">
              <img
                src={parsed.thumburl}
                alt=""
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none'
                }}
              />
            </div>
          )}
          <div className="p-3">
            <div className="text-sm font-medium truncate">{parsed.title || 'Link'}</div>
            {parsed.description && (
              <div className="text-xs text-gray-500 mt-1 line-clamp-2">{parsed.description}</div>
            )}
            {parsed.url && (
              <a
                href={parsed.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  e.stopPropagation()
                  window.open(parsed.url, '_blank')
                }}
                className="text-xs text-blue-500 hover:text-blue-600 mt-1.5 truncate block"
              >
                {parsed.url}
              </a>
            )}
          </div>
        </div>
      )
    }

    // File attachment (subType 6)
    if (subType === 6 && parsed) {
      const fileName = parsed.title || 'File'
      const ext = fileName.split('.').pop()?.toLowerCase() || ''
      const fileInfo = getFileTypeInfo(ext)
      return (
        <div className="border border-gray-200 dark:border-gray-600 rounded-md overflow-hidden bg-white dark:bg-gray-700">
          <div className="p-3 flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
              style={{ backgroundColor: fileInfo.bg }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={fileInfo.color} strokeWidth="1.5">
                {fileInfo.icon}
              </svg>
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium truncate">{fileName}</div>
              <div className="text-xs text-gray-500 mt-0.5 flex items-center gap-2">
                <span className="uppercase">{ext || 'file'}</span>
                {parsed.size && <span>{formatFileSize(parseInt(parsed.size, 10))}</span>}
                {parsed.description && !parsed.size && <span>{parsed.description}</span>}
              </div>
            </div>
          </div>
        </div>
      )
    }

    // Quote/reply (subType 57)
    if (subType === 57 && parsed) {
      return (
        <div>
          {parsed.title && (
            <div className="flex items-center gap-1.5 mb-1">
              <span
                className="w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-semibold text-white shrink-0"
                style={{ backgroundColor: getSenderAvatarBg(parsed.title) }}
              >
                {parsed.title.charAt(0).toUpperCase()}
              </span>
              <span className={`text-xs font-medium ${getSenderColor(parsed.title)}`}>{parsed.title}</span>
            </div>
          )}
          <div className="border-l-2 border-gray-300 dark:border-gray-500 pl-2 py-0.5 text-sm text-gray-600 dark:text-gray-400 whitespace-pre-wrap break-words select-text">
            {parsed.description || message.content || message.displayText || ''}
          </div>
        </div>
      )
    }

    // Forwarded messages (subType 19)
    if (subType === 19 && parsed) {
      return (
        <div className="border border-gray-200 dark:border-gray-600 rounded-md overflow-hidden bg-white dark:bg-gray-700">
          <div className="px-3 py-2 border-b border-gray-100 dark:border-gray-600 bg-gray-50 dark:bg-gray-700/50">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Forwarded Messages
            </span>
          </div>
          <div className="p-3">
            {parsed.title && (
              <div className="text-sm font-medium truncate">{parsed.title}</div>
            )}
            {parsed.description && (
              <div className="text-xs text-gray-500 mt-1 line-clamp-3 whitespace-pre-wrap break-words select-text">
                {parsed.description}
              </div>
            )}
            {!parsed.title && !parsed.description && (
              <div className="text-xs text-gray-500">Chat History</div>
            )}
          </div>
        </div>
      )
    }

    // Mini program card (subType 33, 36)
    if ((subType === 33 || subType === 36) && parsed) {
      const showThumb = parsed.thumburl && parsed.thumburl.startsWith('http')
      return (
        <div className="border border-gray-200 dark:border-gray-600 rounded-md overflow-hidden bg-white dark:bg-gray-700">
          <div className="flex items-center gap-3 p-3">
            {showThumb && (
              <div className="w-12 h-12 rounded-lg bg-gray-100 dark:bg-gray-600 overflow-hidden shrink-0">
                <img
                  src={parsed.thumburl}
                  alt=""
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = 'none'
                  }}
                />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                {!showThumb && (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#8B5CF6" strokeWidth="2" className="shrink-0">
                    <rect x="2" y="2" width="20" height="20" rx="2" ry="2" />
                    <line x1="8" y1="2" x2="8" y2="22" />
                    <line x1="16" y1="2" x2="16" y2="22" />
                  </svg>
                )}
                <span className="text-sm font-medium truncate">{parsed.title || 'Mini Program'}</span>
              </div>
              {parsed.description && (
                <div className="text-xs text-gray-500 mt-0.5 truncate">{parsed.description}</div>
              )}
              <div className="text-[10px] text-purple-500 mt-0.5 font-medium">Mini Program</div>
            </div>
          </div>
        </div>
      )
    }

    // Other XML-structured messages (fallback)
    if (parsed) {
      return (
        <div>
          {parsed.title && (
            <div className="text-sm font-medium mb-1">{parsed.title}</div>
          )}
          {parsed.description && (
            <div className="text-sm text-gray-600 dark:text-gray-400 whitespace-pre-wrap break-words select-text">
              {parsed.description}
            </div>
          )}
          {parsed.url && (
            <a
              href={parsed.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.stopPropagation()
                window.open(parsed.url, '_blank')
              }}
              className="text-xs text-blue-500 hover:text-blue-600 mt-1 truncate block"
            >
              {parsed.url}
            </a>
          )}
          {!parsed.title && !parsed.description && (
            <div className="text-sm whitespace-pre-wrap break-words select-text">
              {message.content || message.displayText || ''}
            </div>
          )}
        </div>
      )
    }

    // Fallback: plain text
    return (
      <div className="text-sm whitespace-pre-wrap break-words select-text">
        {message.content || message.displayText || ''}
      </div>
    )
  }

  return (
    <div className={`px-3 py-2 rounded-lg ${bubbleColor} shadow-sm max-w-xs ${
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
      {renderCard()}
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
