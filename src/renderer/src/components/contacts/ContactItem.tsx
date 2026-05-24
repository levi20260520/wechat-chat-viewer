import { useState, useCallback, useMemo } from 'react'
import type { SessionDTO } from '../../../../shared/types/contact'
import { useAppStore } from '../../stores/app-store'
import { useContactStore } from '../../stores/contact-store'
import ContextMenu from '../common/ContextMenu'

const LABEL_COLORS = [
  '#EF4444', '#F59E0B', '#10B981', '#3B82F6', '#8B5CF6',
  '#EC4899', '#06B6D4', '#84CC16', '#F97316', '#6366F1'
]

const AVATAR_COLORS = [
  'bg-red-500', 'bg-pink-500', 'bg-purple-500', 'bg-indigo-500',
  'bg-blue-500', 'bg-cyan-500', 'bg-teal-500', 'bg-green-500',
  'bg-lime-500', 'bg-yellow-500', 'bg-orange-500', 'bg-amber-500'
]

function hashString(s: string): number {
  let hash = 0
  for (let i = 0; i < s.length; i++) {
    hash = ((hash << 5) - hash + s.charCodeAt(i)) | 0
  }
  return Math.abs(hash)
}

interface Props {
  session: SessionDTO
  onClick: () => void
  isFocused?: boolean
  compact?: boolean
  batchMode?: boolean
  isBatchSelected?: boolean
  onToggleBatch?: (sessionId: string) => void
}

export default function ContactItem({ session, onClick, isFocused, compact, batchMode, isBatchSelected, onToggleBatch }: Props): JSX.Element {
  const { selectedSessionId } = useAppStore()
  const setPendingExportSessionId = useAppStore((s) => s.setPendingExportSessionId)
  const showToast = useAppStore((s) => s.showToast)
  const markAsRead = useContactStore((s) => s.markAsRead)
  const markAsUnread = useContactStore((s) => s.markAsUnread)
  const hideSession = useContactStore((s) => s.hideSession)
  const unhideSession = useContactStore((s) => s.unhideSession)
  const hiddenSessionIds = useContactStore((s) => s.hiddenSessionIds)
  const sessionNotes = useContactStore((s) => s.sessionNotes)
  const sessionColors = useContactStore((s) => s.sessionColors)
  const setSessionColor = useContactStore((s) => s.setSessionColor)
  const sessionNames = useContactStore((s) => s.sessionNames)
  const setSessionName = useContactStore((s) => s.setSessionName)
  const hasNote = !!sessionNotes[session.id]
  const labelColor = sessionColors[session.id] || null
  const customName = sessionNames[session.id] || null
  const displayName = customName || session.displayName
  const isSelected = selectedSessionId === session.id
  const isHidden = hiddenSessionIds.includes(session.id)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null)
  const [showColorPicker, setShowColorPicker] = useState(false)

  const lastTime = formatTime(session.lastMessageTime)

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    setContextMenu({ x: e.clientX, y: e.clientY })
  }, [])

  const handleCopyName = useCallback(() => {
    navigator.clipboard.writeText(session.displayName).then(() => showToast('Copied')).catch(() => {})
  }, [session.displayName, showToast])

  const handleCopyId = useCallback(() => {
    navigator.clipboard.writeText(session.id).then(() => showToast('Copied')).catch(() => {})
  }, [session.id, showToast])

  const avatarColor = useMemo(
    () => AVATAR_COLORS[hashString(session.displayName) % AVATAR_COLORS.length],
    [session.displayName]
  )

  const handleMarkAsRead = useCallback(() => {
    markAsRead(session.id)
  }, [markAsRead, session.id])

  const handleMarkAsUnread = useCallback(() => {
    markAsUnread(session.id)
  }, [markAsUnread, session.id])

  const togglePin = useContactStore((s) => s.togglePin)
  const handleTogglePin = useCallback(() => {
    togglePin(session.id)
  }, [togglePin, session.id])

  const handleToggleHide = useCallback(() => {
    if (isHidden) {
      unhideSession(session.id)
    } else {
      hideSession(session.id)
    }
  }, [isHidden, hideSession, unhideSession, session.id])

  const handleRename = useCallback(() => {
    const newName = window.prompt('Rename session:', customName || session.displayName)
    if (newName !== null) {
      setSessionName(session.id, newName.trim() ? newName.trim() : '')
    }
  }, [session.id, session.displayName, customName, setSessionName])

  const handleExportChat = useCallback(() => {
    onClick()
    setPendingExportSessionId(session.id)
  }, [onClick, setPendingExportSessionId, session.id])

  const contextItems = [
    { label: 'Copy Name', onClick: handleCopyName },
    { label: 'Copy Session ID', onClick: handleCopyId },
    { label: customName ? 'Edit Name' : 'Rename', onClick: handleRename },
    ...(session.unreadCount > 0
      ? [{ label: 'Mark as Read', onClick: handleMarkAsRead }]
      : [{ label: 'Mark as Unread', onClick: handleMarkAsUnread }]),
    { label: session.isPinned ? 'Unpin' : 'Pin', onClick: handleTogglePin },
    { label: isHidden ? 'Unhide' : 'Hide', onClick: handleToggleHide },
    { label: 'Export Chat', onClick: handleExportChat },
    ...(labelColor ? [{ label: 'Clear Color', onClick: () => setSessionColor(session.id, '') }] : [])
  ]

  return (
    <>
      <button
        onClick={batchMode && onToggleBatch ? () => onToggleBatch(session.id) : onClick}
        onContextMenu={handleContextMenu}
        className={`w-full text-left px-3 flex items-center hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors border-b border-gray-100 dark:border-gray-700 outline-none group ${
          compact ? 'py-1.5 gap-2' : 'py-2.5 gap-3'
        } ${
          isSelected ? 'bg-wechat-green/10 dark:bg-wechat-green/20' : ''
        } ${
          isFocused ? 'ring-2 ring-wechat-green/50 ring-inset' : ''
        }`}
        style={labelColor ? { borderLeft: `3px solid ${labelColor}`, paddingLeft: 'calc(0.75rem - 3px)' } : undefined}
        title={hasNote && !batchMode ? sessionNotes[session.id] : undefined}
      >
        {/* Batch checkbox */}
        {batchMode && (
          <div
            className={`shrink-0 w-4 h-4 rounded border-2 flex items-center justify-center transition-colors ${
              isBatchSelected
                ? 'bg-wechat-green border-wechat-green text-white'
                : 'border-gray-300 dark:border-gray-500'
            }`}
          >
            {isBatchSelected && (
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            )}
          </div>
        )}
        {/* Avatar */}
        <div
          className={`shrink-0 flex items-center justify-center text-white font-medium ${
            compact ? 'w-8 h-8 text-xs' : 'w-10 h-10 text-sm'
          } ${
            session.isGroup ? 'rounded-full' : 'rounded-md'
          } ${avatarColor}`}
        >
          {session.isGroup ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          ) : (
            displayName.charAt(0).toUpperCase()
          )}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium truncate flex items-center gap-1 select-text">
              {session.isPinned && (
                <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" className="text-gray-400 shrink-0">
                  <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
                </svg>
              )}
              {hasNote && (
                <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" className="text-yellow-500 shrink-0">
                  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                </svg>
              )}
              {session.displayName}
            </span>
            <span
              className="text-[10px] text-gray-400 shrink-0 ml-1"
              title={session.lastMessageTime ? new Date(session.lastMessageTime * 1000).toLocaleString() : undefined}
            >
              {lastTime}
            </span>
          </div>
          <div className="flex items-center justify-between mt-0.5">
            <span className="text-xs text-gray-500 truncate flex items-center gap-1 select-text">
              {session.isMuted && (
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-gray-300 shrink-0">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </svg>
              )}
              {session.lastMessagePreview || ''}
            </span>
            {session.unreadCount > 0 && (
              <span className="shrink-0 ml-1 px-1.5 py-0.5 bg-red-500 text-white text-[10px] rounded-full min-w-[18px] text-center">
                {session.unreadCount > 99 ? '99+' : session.unreadCount}
              </span>
            )}
          </div>
        </div>
        {/* Hover quick actions */}
        <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 shrink-0 relative">
          {/* Color label picker */}
          <button
            onClick={(e) => { e.stopPropagation(); setShowColorPicker(!showColorPicker) }}
            className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-600 text-gray-400 hover:text-gray-600 transition-colors"
            title="Set color label"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill={labelColor || 'none'} stroke="currentColor" strokeWidth="2" style={labelColor ? { color: labelColor } : undefined}>
              <circle cx="12" cy="12" r="10" />
            </svg>
          </button>
          {showColorPicker && (
            <div className="absolute bottom-full left-0 mb-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg p-1.5 flex gap-1 z-30">
              {LABEL_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={(e) => { e.stopPropagation(); setSessionColor(session.id, c); setShowColorPicker(false) }}
                  className="w-5 h-5 rounded-full border-2 border-white dark:border-gray-600 hover:scale-125 transition-transform shadow-sm"
                  style={{ backgroundColor: c }}
                  title={c}
                />
              ))}
              {labelColor && (
                <button
                  onClick={(e) => { e.stopPropagation(); setSessionColor(session.id, ''); setShowColorPicker(false) }}
                  className="w-5 h-5 rounded-full border border-gray-300 dark:border-gray-500 flex items-center justify-center hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                  title="Remove color"
                >
                  <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor" className="text-gray-400">
                    <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
                  </svg>
                </button>
              )}
            </div>
          )}
          {/* Existing hover actions */}
          {session.unreadCount > 0 && (
            <button
              onClick={(e) => { e.stopPropagation(); handleMarkAsRead() }}
              className="p-1 rounded hover:bg-blue-100 dark:hover:bg-blue-900/30 text-gray-400 hover:text-blue-500 transition-colors"
              title="Mark as read"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 11l3 3L22 4" />
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
              </svg>
            </button>
          )}
          <button
            onClick={(e) => { e.stopPropagation(); handleTogglePin() }}
            className={`p-1 rounded transition-colors ${
              session.isPinned
                ? 'text-gray-500 bg-gray-100 dark:bg-gray-600'
                : 'text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-600 hover:text-gray-600'
            }`}
            title={session.isPinned ? 'Unpin' : 'Pin'}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill={session.isPinned ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
              <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
            </svg>
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); handleToggleHide() }}
            className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-600 text-gray-400 hover:text-gray-500 transition-colors"
            title={isHidden ? 'Unhide' : 'Hide'}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              {isHidden ? (
                <>
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </>
              ) : (
                <>
                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                  <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                  <line x1="1" y1="1" x2="23" y2="23" />
                </>
              )}
            </svg>
          </button>
        </div>
      </button>
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={contextItems}
          onClose={() => setContextMenu(null)}
        />
      )}
    </>
  )
}

function formatTime(timestamp: number): string {
  if (!timestamp) return ''

  const date = new Date(timestamp * 1000)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterday = new Date(today.getTime() - 86400000)
  const msgDay = new Date(date.getFullYear(), date.getMonth(), date.getDate())

  if (msgDay.getTime() === today.getTime()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
  if (msgDay.getTime() === yesterday.getTime()) {
    return 'Yesterday'
  }

  if (date.getFullYear() === now.getFullYear()) {
    return date.toLocaleDateString([], { month: '2-digit', day: '2-digit' })
  }

  return date.toLocaleDateString([], {
    year: '2-digit',
    month: '2-digit',
    day: '2-digit'
  })
}
