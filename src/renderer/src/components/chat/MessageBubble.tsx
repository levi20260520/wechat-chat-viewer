import { useState, useCallback } from 'react'
import type { MessageDTO } from '../../../../shared/types/message'
import { MessageType } from '../../../../shared/types/message'
import { parseSystemMessage, parseLocationContent, parseContactCardContent, parseXmlContent } from '../../../../shared/utils/message-parser'
import { useContactStore } from '../../stores/contact-store'
import { useAppStore } from '../../stores/app-store'
import MessageText from './MessageText'
import MessageImage from './MessageImage'
import MessageFileLink from './MessageFileLink'
import MessageSticker from './MessageSticker'
import MessageVideo from './MessageVideo'
import MessageVoice from './MessageVoice'
import Lightbox from '../common/Lightbox'
import ContextMenu from '../common/ContextMenu'

interface Props {
  message: MessageDTO
  highlight?: string
  isCurrentMatch?: boolean
  compact?: boolean
  onSenderClick?: (senderName: string) => void
  selectMode?: boolean
  isSelected?: boolean
  onToggleSelect?: (messageId: string, index?: number, shiftKey?: boolean) => void
  showTimestamp?: boolean
  timestampFormat?: 'off' | 'absolute' | 'relative'
  msgIndex?: number
  msgTotal?: number
  onFilterByType?: (type: number) => void
  onAddToNote?: (text: string) => void
  onFilterBySender?: (senderName: string) => void
  onFilterByDate?: (timestamp: number) => void
  onHideMessage?: (messageId: string) => void
  isHidden?: boolean
  showTypeBadge?: boolean
  wordWrap?: boolean
  hideMedia?: boolean
}

function formatRelative(timestamp: number): string {
  const diff = Date.now() / 1000 - timestamp
  if (diff < 60) return 'just now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  const d = new Date(timestamp * 1000)
  const now = new Date()
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  const msgDay = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  if (msgDay.getTime() === yesterday.getTime()) {
    return 'Yesterday ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
  if (diff < 604800) {
    return d.toLocaleDateString([], { weekday: 'short' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

const TYPE_LABELS: Record<number, string> = {
  [MessageType.TEXT]: 'Text',
  [MessageType.IMAGE]: 'Image',
  [MessageType.VOICE]: 'Voice',
  [MessageType.CARD]: 'Contact Card',
  [MessageType.VIDEO]: 'Video',
  [MessageType.EMOJI]: 'Emoji',
  [MessageType.LOCATION]: 'Location',
  [MessageType.FILE_LINK_QUOTE]: 'File/Link',
  [MessageType.SYSTEM]: 'System',
  [MessageType.SYSTEM_ACTION]: 'System Action'
}

const TYPE_BADGE_LABELS: Record<number, string> = {
  [MessageType.TEXT]: 'TXT',
  [MessageType.IMAGE]: 'IMG',
  [MessageType.VOICE]: 'AUD',
  [MessageType.CARD]: 'CRD',
  [MessageType.VIDEO]: 'VID',
  [MessageType.EMOJI]: 'STK',
  [MessageType.LOCATION]: 'LOC',
  [MessageType.FILE_LINK_QUOTE]: 'LNK',
  [MessageType.SYSTEM]: 'SYS',
  [MessageType.SYSTEM_ACTION]: 'SYS'
}

function MediaPlaceholder({ label, onClick }: { label: string; onClick?: (path: string) => void }): JSX.Element {
  return (
    <div className="px-3 py-2 rounded-lg bg-gray-100 dark:bg-gray-800 border border-dashed border-gray-300 dark:border-gray-600 flex items-center gap-2 cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors select-none"
      onClick={() => onClick?.('')}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-gray-400">
        <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <polyline points="21 15 16 10 5 21" />
      </svg>
      <span className="text-xs text-gray-500 italic">[{label}]</span>
    </div>
  )
}

export default function MessageBubble({ message, highlight, isCurrentMatch, compact, onSenderClick, selectMode, isSelected, onToggleSelect, showTimestamp, timestampFormat, msgIndex, msgTotal, onFilterByType, onAddToNote, onFilterBySender, onFilterByDate, onHideMessage, isHidden, showTypeBadge, wordWrap, hideMedia }: Props): JSX.Element {
  const [lightboxImage, setLightboxImage] = useState<string | null>(null)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null)
  const [showDetail, setShowDetail] = useState(false)
  const [hovered, setHovered] = useState(false)

  const isSelf = message.isSent
  const alignment = isSelf ? 'justify-end' : 'justify-start'

  const handleImageClick = useCallback((path: string) => {
    if (path) setLightboxImage(path)
  }, [])

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setContextMenu({ x: e.clientX, y: e.clientY })
  }, [])

  const handleClick = useCallback(() => {
    setShowDetail((v) => !v)
  }, [])

  const showToast = useAppStore((s) => s.showToast)
  const selectedSessionId = useAppStore((s) => s.selectedSessionId)

  const handleCopyMessageReference = useCallback(() => {
    const ref = `${selectedSessionId}:${message.id}`
    navigator.clipboard.writeText(ref).then(() => showToast('Copied')).catch(() => {})
  }, [selectedSessionId, message.id, showToast])

  const handleCopyText = useCallback(() => {
    const text = message.content || message.displayText || ''
    navigator.clipboard.writeText(text).then(() => showToast('Copied')).catch(() => {})
  }, [message.content, message.displayText, showToast])

  const handleCopyWithSender = useCallback(() => {
    const sender = message.senderName || (message.isSent ? 'Me' : 'Unknown')
    const text = message.content || message.displayText || ''
    navigator.clipboard.writeText(`${sender}: ${text}`).then(() => showToast('Copied')).catch(() => {})
  }, [message.content, message.displayText, message.senderName, message.isSent, showToast])

  const handleCopyId = useCallback(() => {
    navigator.clipboard.writeText(message.id).then(() => showToast('Copied')).catch(() => {})
  }, [message.id, showToast])

  const handleCopyRaw = useCallback(() => {
    const raw = message.content || message.displayText || ''
    navigator.clipboard.writeText(raw).then(() => showToast('Copied raw')).catch(() => {})
  }, [message.content, message.displayText, showToast])

  const handleCopySenderName = useCallback(() => {
    const name = message.senderName || (message.isSent ? 'Me' : 'Unknown')
    navigator.clipboard.writeText(name).then(() => showToast('Copied')).catch(() => {})
  }, [message.senderName, message.isSent, showToast])

  const handleCopyMessageLink = useCallback(() => {
    const ts = new Date(message.timestamp * 1000).toLocaleString()
    const sender = message.senderName || (message.isSent ? 'Me' : 'Unknown')
    const preview = (message.content || message.displayText || '').slice(0, 80)
    const text = `[${ts} ${sender}] ${preview}`
    navigator.clipboard.writeText(text).then(() => showToast('Copied')).catch(() => {})
  }, [message.timestamp, message.senderName, message.isSent, message.content, message.displayText, showToast])

  const handleCopyAsMarkdown = useCallback(() => {
    const ts = new Date(message.timestamp * 1000).toISOString().replace('T', ' ').slice(0, 19)
    const sender = message.senderName || (message.isSent ? 'Me' : 'Unknown')
    const content = message.content || message.displayText || ''
    const text = `\`${ts}\` **${sender}**: ${content}`
    navigator.clipboard.writeText(text).then(() => showToast('Copied')).catch(() => {})
  }, [message.timestamp, message.senderName, message.isSent, message.content, message.displayText, showToast])

  const handleCopyTimestamp = useCallback(() => {
    const ts = new Date(message.timestamp * 1000).toLocaleString()
    navigator.clipboard.writeText(ts).then(() => showToast('Copied')).catch(() => {})
  }, [message.timestamp, showToast])

  const handleCopyImage = useCallback(async () => {
    try {
      const url = await window.wechatAPI.getMediaPath(message.id)
      if (!url) return
      const res = await fetch(url)
      const blob = await res.blob()
      await navigator.clipboard.write([new ClipboardItem({ [blob.type || 'image/png']: blob })])
    } catch {
      // Silently fail - clipboard API may not support write
    }
  }, [message.id])

  const handleShowInExplorer = useCallback(() => {
    window.wechatAPI.showItemInFolder(message.id).catch(() => {})
  }, [message.id])

  const handleOpenFile = useCallback(() => {
    window.wechatAPI.openFile(message.id).catch(() => {})
  }, [message.id])

  const bookmarkedMessageIds = useContactStore((s) => s.bookmarkedMessageIds)
  const toggleBookmark = useContactStore((s) => s.toggleBookmark)
  const isBookmarked = bookmarkedMessageIds.includes(message.id)

  const handleCopyAsQuote = useCallback(() => {
    const ts = new Date(message.timestamp * 1000).toLocaleString()
    const sender = message.senderName || (message.isSent ? 'Me' : 'Unknown')
    const text = message.content || message.displayText || `[${typeLabel}]`
    const quoted = text.split('\n').map((line) => `> ${line}`).join('\n')
    navigator.clipboard.writeText(`> ${ts} ${sender}:\n${quoted}`).then(
      () => showToast('Copied as quote'),
      () => {}
    )
  }, [message, showToast, typeLabel])

  const handleCopyAsJson = useCallback(() => {
    const obj = {
      id: message.id,
      serverId: message.serverId,
      type: message.type,
      subType: message.subType,
      timestamp: message.timestamp,
      isSent: message.isSent,
      senderName: message.senderName,
      content: message.content,
      displayText: message.displayText,
      formattedContent: message.formattedContent
    }
    navigator.clipboard.writeText(JSON.stringify(obj, null, 2)).then(() => showToast('Copied')).catch(() => {})
  }, [message, showToast])

  const handleToggleBookmark = useCallback(() => {
    toggleBookmark(message.id)
  }, [toggleBookmark, message.id])

  const handleExportMessage = useCallback(() => {
    const lines: string[] = [
      `Message Export`,
      `=`.repeat(40),
      `Message ID: ${message.id}`,
      `Server ID: ${message.serverId || 'N/A'}`,
      `Type: ${typeLabel}${message.subType ? ` (sub ${message.subType})` : ''}`,
      `Timestamp: ${new Date(message.timestamp * 1000).toISOString().replace('T', ' ').slice(0, 19)}`,
      `Sender: ${message.senderName || (message.isSent ? 'Me' : 'Unknown')}`,
      `Sent: ${message.isSent ? 'Yes' : 'No'}`,
      ``,
      `Content:`,
      message.content || message.displayText || `[${typeLabel}]`,
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `message-${message.id.slice(0, 8)}.txt`
    a.click()
    URL.revokeObjectURL(url)
    showToast('Message saved')
  }, [message, typeLabel, showToast])

  const handleSearchWeb = useCallback(() => {
    const text = (message.content || message.displayText || '').trim().slice(0, 200)
    if (!text) return
    window.open(`https://www.google.com/search?q=${encodeURIComponent(text)}`, '_blank')
  }, [message.content, message.displayText])

  const handleTranslate = useCallback(() => {
    const text = (message.content || message.displayText || '').trim().slice(0, 500)
    if (!text) return
    window.open(`https://translate.google.com/?text=${encodeURIComponent(text)}`, '_blank')
  }, [message.content, message.displayText])

  const handleCopyFilePath = useCallback(() => {
    const paths = message.mediaPaths
    if (!paths || paths.length === 0) return
    navigator.clipboard.writeText(paths.join('\n')).then(() => showToast('Copied path')).catch(() => {})
  }, [message.mediaPaths, showToast])

  const contextItems = (() => {
    const items = [
      { label: 'Copy Text', onClick: handleCopyText },
      { label: 'Copy with Sender', onClick: handleCopyWithSender },
      { label: 'Copy Message ID', onClick: handleCopyId },
      { label: 'Copy Message Reference', onClick: handleCopyMessageReference },
      { label: 'Copy Timestamp', onClick: handleCopyTimestamp },
      { label: 'Copy Message Link', onClick: handleCopyMessageLink },
      { label: 'Copy as Markdown', onClick: handleCopyAsMarkdown },
      { label: 'Copy as Quote', onClick: handleCopyAsQuote },
      { label: 'Copy as JSON', onClick: handleCopyAsJson },
      ...(message.senderName
        ? [{ label: `Copy Sender (${message.senderName})`, onClick: handleCopySenderName }]
        : []),
      { label: 'Export Message', onClick: handleExportMessage }
    ]

    // Search Web / Translate for text messages
    if ((message.content || message.displayText || '').trim()) {
      items.push({ label: 'Search Web', onClick: handleSearchWeb })
      items.push({ label: 'Translate', onClick: handleTranslate })
    }

    // Copy Raw Content for XML/rich messages
    if (message.content && message.content.startsWith('<')) {
      items.push({ label: 'Copy Raw Content', onClick: handleCopyRaw })
    }

    // Copy Image for image messages
    if (message.type === MessageType.IMAGE) {
      items.unshift({ label: 'Copy Image', onClick: handleCopyImage })
    }

    // Show in Explorer for media messages
    if (message.type === MessageType.IMAGE || message.type === MessageType.VIDEO || message.type === MessageType.EMOJI) {
      items.push({ label: 'Show in Explorer', onClick: handleShowInExplorer })
      if (message.mediaPaths && message.mediaPaths.length > 0) {
        items.push({ label: 'Copy File Path', onClick: handleCopyFilePath })
      }
    }

    // Open Link / Open File for file/link messages
    if (message.type === MessageType.FILE_LINK_QUOTE) {
      const content = message.content || message.formattedContent || ''
      if (content.startsWith('<')) {
        const parsed = parseXmlContent(content)
        if (parsed.url) {
          items.unshift({ label: 'Open Link', onClick: () => { window.open(parsed.url, '_blank') } })
        }
      }
      if (message.subType === 6) {
        items.push({ label: 'Open File', onClick: handleOpenFile })
      }
    }

    // Open in Maps for location
    if (message.type === MessageType.LOCATION) {
      const loc = parseLocationContent(message.content || message.displayText || '')
      if (loc) {
        const mapsUrl = loc.lat && loc.lng
          ? `https://www.google.com/maps?q=${loc.lat},${loc.lng}`
          : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(loc.address || loc.name)}`
        items.unshift({ label: 'Open in Maps', onClick: () => { window.open(mapsUrl, '_blank') } })
      }
    }

    // Add to note
    if (onAddToNote) {
      items.push({
        label: 'Add to Note',
        onClick: () => {
          const ts = new Date(message.timestamp * 1000).toLocaleString()
          const sender = message.senderName || (message.isSent ? 'Me' : 'Other')
          const text = message.content || message.displayText || `[${typeLabel}]`
          onAddToNote(`[${ts}] ${sender}: ${text}`)
          showToast('Added to note')
        }
      })
    }

    // Filter by this sender (group chats only)
    if (onFilterBySender && message.senderName && !message.isSent) {
      items.push({
        label: `Filter by ${message.senderName}`,
        onClick: () => onFilterBySender(message.senderName)
      })
    }

    // Filter by this date
    if (onFilterByDate) {
      const d = new Date(message.timestamp * 1000)
      d.setHours(0, 0, 0, 0)
      const dateStr = d.toLocaleDateString()
      items.push({
        label: `Filter by ${dateStr}`,
        onClick: () => onFilterByDate(Math.floor(d.getTime() / 1000))
      })
    }

    // Hide / Unhide message
    if (onHideMessage) {
      items.push({ label: isHidden ? 'Unhide Message' : 'Hide Message', onClick: () => onHideMessage(message.id) })
    }
    // Bookmark / Unbookmark
    items.push({ label: isBookmarked ? 'Unbookmark' : 'Bookmark', onClick: handleToggleBookmark })

    return items
  })()

  const typeLabel = TYPE_LABELS[message.type] || `Type ${message.type}`
  const fullTimestamp = new Date(message.timestamp * 1000).toLocaleString()

  // System messages get special centered rendering
  if (message.type === MessageType.SYSTEM || message.type === MessageType.SYSTEM_ACTION) {
    const rawText = message.content || message.displayText || ''
    const text = rawText.startsWith('<') ? parseSystemMessage(rawText) : rawText
    return (
      <div
        className={`flex justify-center items-center gap-1.5 mb-3 ${selectMode ? 'cursor-pointer' : ''}`}
        onClick={(e) => { if (selectMode && onToggleSelect) onToggleSelect(message.id, msgIndex, e.shiftKey) }}
      >
        {selectMode && (
          <button
            onClick={(e) => { e.stopPropagation(); onToggleSelect?.(message.id, msgIndex, e.shiftKey) }}
            className={`shrink-0 w-4 h-4 rounded border-2 flex items-center justify-center transition-colors ${
              isSelected
                ? 'bg-wechat-green border-wechat-green text-white'
                : 'border-gray-300 dark:border-gray-500 hover:border-wechat-green'
            }`}
          >
            {isSelected && (
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            )}
          </button>
        )}
        <span className="text-xs text-gray-400 dark:text-gray-500 bg-gray-100 dark:bg-gray-800 px-3 py-1 rounded-full max-w-[80%] text-center select-text">
          {text}
        </span>
      </div>
    )
  }

  const renderContent = (): JSX.Element => {
    switch (message.type) {
      case MessageType.TEXT:
        return <MessageText message={message} highlight={highlight} isCurrentMatch={isCurrentMatch} compact={compact} onSenderClick={onSenderClick} wordWrap={wordWrap} />
      case MessageType.IMAGE:
        if (hideMedia) return <MediaPlaceholder label="Image" onClick={handleImageClick} />
        return <MessageImage message={message} onClick={handleImageClick} />
      case MessageType.VIDEO:
        if (hideMedia) return <MediaPlaceholder label="Video" onClick={handleImageClick} />
        return <MessageVideo message={message} isCurrentMatch={isCurrentMatch} onClick={handleImageClick} />
      case MessageType.VOICE:
        return <MessageVoice message={message} isCurrentMatch={isCurrentMatch} />
      case MessageType.EMOJI:
        if (hideMedia) return <MediaPlaceholder label="Sticker" />
        return <MessageSticker message={message} isCurrentMatch={isCurrentMatch} />
      case MessageType.FILE_LINK_QUOTE:
        return <MessageFileLink message={message} highlight={highlight} isCurrentMatch={isCurrentMatch} compact={compact} onSenderClick={onSenderClick} />
      case MessageType.LOCATION: {
        const loc = parseLocationContent(message.content || message.displayText || '')
        const mapsUrl = loc
          ? loc.lat && loc.lng
            ? `https://www.google.com/maps?q=${loc.lat},${loc.lng}`
            : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(loc.address || loc.name)}`
          : null
        return (
          <button
            onClick={(e) => {
              e.stopPropagation()
              if (mapsUrl) window.open(mapsUrl, '_blank')
            }}
            disabled={!mapsUrl}
            className={`max-w-xs p-2 bg-gray-200 dark:bg-gray-600 rounded-lg flex items-center gap-2 text-sm text-gray-500 text-left hover:bg-gray-300 dark:hover:bg-gray-500 transition-colors disabled:cursor-default ${isCurrentMatch ? 'ring-2 ring-orange-400' : ''}`}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={mapsUrl ? '#EF4444' : 'currentColor'} strokeWidth="2" className="shrink-0">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            <div className="min-w-0">
              {loc ? (
                <>
                  <div className="font-medium truncate">{loc.name}</div>
                  {loc.address && <div className="text-xs text-gray-400 truncate">{loc.address}</div>}
                  {mapsUrl && <div className="text-[10px] text-blue-500 mt-0.5">View on Maps</div>}
                </>
              ) : (
                <span>Location</span>
              )}
            </div>
          </button>
        )
      }
      case MessageType.CARD: {
        const card = parseContactCardContent(message.content || message.displayText || '')
        return (
          <div className={`max-w-xs p-2 bg-gray-200 dark:bg-gray-600 rounded-lg flex items-center gap-2 text-sm ${isCurrentMatch ? 'ring-2 ring-orange-400' : ''}`}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#3B82F6" strokeWidth="2" className="shrink-0">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            <div className="min-w-0 text-gray-500">
              {card ? (
                <>
                  <div className="font-medium text-gray-700 dark:text-gray-300 truncate">{card.nickname || card.username}</div>
                  {card.alias && <div className="text-xs text-gray-400 truncate">Alias: {card.alias}</div>}
                  {card.username && card.nickname && (
                    <div className="text-xs text-gray-400 truncate font-mono">{card.username}</div>
                  )}
                </>
              ) : (
                <span>Contact Card</span>
              )}
            </div>
          </div>
        )
      }
      default:
        return <MessageText message={message} highlight={highlight} isCurrentMatch={isCurrentMatch} compact={compact} onSenderClick={onSenderClick} wordWrap={wordWrap} />
    }
  }

  const tailColor = isSelf
    ? 'bg-wechat-bubble-self dark:bg-wechat-bubble-self-dark'
    : 'bg-wechat-bubble-other dark:bg-wechat-bubble-other-dark'

  return (
    <div
      className={`flex ${alignment} items-center gap-1.5 ${compact ? 'mb-0.5' : 'mb-3'} group ${isHidden ? 'opacity-40 grayscale' : ''}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onDoubleClick={(e) => {
        if (selectMode) return
        e.stopPropagation()
        handleCopyText()
      }}
      onClick={(e) => { if (selectMode && onToggleSelect) onToggleSelect(message.id, msgIndex, e.shiftKey) }}
    >
      {/* Select checkbox */}
      {selectMode && (
        <button
          onClick={(e) => { e.stopPropagation(); onToggleSelect?.(message.id, msgIndex, e.shiftKey) }}
          className={`shrink-0 w-4 h-4 rounded border-2 flex items-center justify-center transition-colors ${
            isSelected
              ? 'bg-wechat-green border-wechat-green text-white'
              : 'border-gray-300 dark:border-gray-500 hover:border-wechat-green'
          }`}
        >
          {isSelected && (
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          )}
        </button>
      )}
      <div className={`max-w-[70%] relative ${isSelf ? 'pr-0.5' : 'pl-0.5'}`} onContextMenu={handleContextMenu}>
        {/* Bookmark indicator */}
        {isBookmarked && (
          <div className={`absolute -top-1.5 ${isSelf ? '-right-1' : '-left-1'} z-10`}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="#F59E0B" stroke="#F59E0B" strokeWidth="1">
              <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
            </svg>
          </div>
        )}
        {/* Bubble tail */}
        <div
          className={`absolute top-2 w-2 h-2 rotate-45 ${tailColor} ${
            isSelf ? '-right-1' : '-left-1'
          }`}
        />
        <div onClick={handleClick} className="cursor-pointer relative z-10">
          {renderContent()}
        </div>
        {/* Always-visible timestamp */}
        {(showTimestamp || showTypeBadge) && (
          <div className={`mt-0.5 flex items-center gap-1.5 ${isSelf ? 'justify-end' : 'justify-start'}`}>
            {showTypeBadge && (
              <span
                className="text-[9px] text-gray-400 dark:text-gray-500 bg-gray-100 dark:bg-gray-800 px-1 py-0.5 rounded font-medium uppercase tracking-wider"
                title={typeLabel}
              >
                {TYPE_BADGE_LABELS[message.type] || `T${message.type}`}
              </span>
            )}
            {showTimestamp && message.timestamp && (
              <span
                className="text-[10px] text-gray-400 dark:text-gray-500"
                title={new Date(message.timestamp * 1000).toLocaleString()}
              >
                {timestampFormat === 'relative'
                  ? formatRelative(message.timestamp)
                  : new Date(message.timestamp * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                }
              </span>
            )}
          </div>
        )}
        {/* Hover actions */}
        {hovered && !showDetail && (
          <div className={`flex items-center gap-0.5 mt-0.5 ${isSelf ? 'justify-end' : 'justify-start'}`}>
            <button
              onClick={(e) => { e.stopPropagation(); handleToggleBookmark() }}
              className={`p-1 rounded transition-colors ${isBookmarked ? 'text-yellow-500 hover:text-yellow-600' : 'text-gray-400 hover:text-yellow-500'}`}
              title={isBookmarked ? 'Unbookmark' : 'Bookmark'}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill={isBookmarked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
              </svg>
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); handleCopyText() }}
              className="p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
              title="Copy text"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); handleCopyMessageLink() }}
              className="p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
              title="Copy message link"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
              </svg>
            </button>
            {(message.type === MessageType.IMAGE || message.type === MessageType.VIDEO || message.type === MessageType.EMOJI) && (
              <button
                onClick={(e) => { e.stopPropagation(); handleShowInExplorer() }}
                className="p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                title="Show in Explorer"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
                </svg>
              </button>
            )}
            {message.type === MessageType.IMAGE && (
              <button
                onClick={(e) => { e.stopPropagation(); handleCopyImage() }}
                className="p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                title="Copy image"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <polyline points="21 15 16 10 5 21" />
                </svg>
              </button>
            )}
            {message.type === MessageType.FILE_LINK_QUOTE && (() => {
              const content = message.content || message.formattedContent || ''
              if (content.startsWith('<')) {
                const parsed = parseXmlContent(content)
                if (parsed.url) {
                  return (
                    <button
                      onClick={(e) => { e.stopPropagation(); window.open(parsed.url, '_blank') }}
                      className="p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-400 hover:text-blue-500 transition-colors"
                      title="Open link"
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                        <polyline points="15 3 21 3 21 9" />
                        <line x1="10" y1="14" x2="21" y2="3" />
                      </svg>
                    </button>
                  )
                }
              }
              return null
            })()}
            {message.type === MessageType.FILE_LINK_QUOTE && message.subType === 6 && (
              <button
                onClick={(e) => { e.stopPropagation(); handleOpenFile() }}
                className="p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-400 hover:text-blue-500 transition-colors"
                title="Open file"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                </svg>
              </button>
            )}
          </div>
        )}
        {showDetail && (
          <div className={`mt-1 px-3 py-1.5 rounded-md bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[10px] text-gray-500 dark:text-gray-400 space-y-0.5 ${isSelf ? 'text-right' : 'text-left'}`}>
            <div>
              {onFilterByType ? (
                <button
                  onClick={(e) => { e.stopPropagation(); onFilterByType(message.type) }}
                  className="font-medium text-wechat-green hover:text-emerald-600 underline transition-colors"
                  title={`Filter to ${typeLabel} only`}
                >
                  {typeLabel}
                </button>
              ) : (
                <span className="font-medium text-gray-600 dark:text-gray-300">{typeLabel}</span>
              )}
              {message.subType ? ` / sub ${message.subType}` : ''}
            </div>
            {(msgIndex !== undefined || msgTotal !== undefined) && (
              <div>Message {msgIndex !== undefined ? msgIndex + 1 : '?'}{msgTotal !== undefined ? ` of ${msgTotal}` : ''}</div>
            )}
            <div>{fullTimestamp}</div>
            <div className="select-all">{message.id}</div>
            {message.senderName && <div>Sender: {message.senderName}</div>}
          </div>
        )}
      </div>
      {lightboxImage && (
        <Lightbox
          imagePath={lightboxImage}
          messageId={message.id}
          onClose={() => setLightboxImage(null)}
        />
      )}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={contextItems}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  )
}
