import { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import { useMessages } from '../../hooks/useMessages'
import { useAppStore } from '../../stores/app-store'
import { useContactStore } from '../../stores/contact-store'
import MessageList from './MessageList'
import ExportDialog from '../export/ExportDialog'
import ExportProgress from '../export/ExportProgress'
import MediaGallery from './MediaGallery'
import ContactInfoPopover from '../contacts/ContactInfoPopover'
import ChatStatsPopover from './ChatStatsPopover'
import ShortcutsDialog from './ShortcutsDialog'
import ContextMenu from '../common/ContextMenu'
import type { ExportFormat, ExportProgress as ExportProgressType } from '../../../../shared/types/export'
import { MessageType } from '../../../../shared/types/message'

function formatDateShort(timestamp: number): string {
  return new Date(timestamp * 1000).toLocaleDateString([], { month: 'short', day: 'numeric' })
}

function formatRelativeTimeShort(timestamp: number): string {
  const diff = Date.now() / 1000 - timestamp
  if (diff < 60) return 'just now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  if (diff < 2592000) return `${Math.floor(diff / 86400)}d ago`
  if (diff < 31536000) return `${Math.floor(diff / 2592000)}mo ago`
  return `${Math.floor(diff / 31536000)}y ago`
}

function formatDuration(startTs: number, endTs: number): string {
  const diffDays = Math.ceil((endTs - startTs) / 86400)
  if (diffDays < 1) return ''
  if (diffDays < 30) return `(${diffDays}d)`
  if (diffDays < 365) {
    const months = Math.round(diffDays / 30)
    return `(${months}mo)`
  }
  const years = Math.round(diffDays / 365)
  const remMonths = Math.round((diffDays % 365) / 30)
  if (remMonths > 0) return `(${years}y ${remMonths}mo)`
  return `(${years}y)`
}

const TYPE_FILTER_LABELS: Record<number, string> = {
  [MessageType.TEXT]: 'Text',
  [MessageType.IMAGE]: 'Image',
  [MessageType.VIDEO]: 'Video',
  [MessageType.VOICE]: 'Voice',
  [MessageType.EMOJI]: 'Sticker',
  [MessageType.LOCATION]: 'Location',
  [MessageType.FILE_LINK_QUOTE]: 'File/Link',
  [MessageType.SYSTEM]: 'System'
}

interface Props {
  sessionId: string
  targetMessageId?: string | null
  onTargetMessageRendered?: () => void
}

export default function ChatView({ sessionId, targetMessageId, onTargetMessageRendered }: Props): JSX.Element {
  const { messages, loading, hasMore, total, loadMessages, loadMore, highlightMessageId, reset, jumpToMessage, jumpToDate } = useMessages(sessionId)
  const { setSelectedSessionId, compactMode, toggleCompactMode, pendingExportSessionId, setPendingExportSessionId, navigateBack, navigateForward, toggleSidebar } = useAppStore()
  const sessions = useContactStore((s) => s.sessions)
  const markAsRead = useContactStore((s) => s.markAsRead)
  const sessionNames = useContactStore((s) => s.sessionNames)
  const sessionColors = useContactStore((s) => s.sessionColors)
  const setSessionColor = useContactStore((s) => s.setSessionColor)
  const sessionColor = sessionColors[sessionId] || null
  const session = useMemo(
    () => sessions.find((s) => s.id === sessionId),
    [sessions, sessionId]
  )
  const customName = (session && sessionNames[session.id]) || null
  const displayName = customName || session?.displayName || 'Chat'
  const isGroup = session?.isGroup || false

  const bookmarkedIds = useContactStore((s) => s.bookmarkedMessageIds)
  const hiddenMessageIds = useContactStore((s) => s.hiddenMessageIds)
  const toggleBookmark = useContactStore((s) => s.toggleBookmark)
  const toggleHideMessage = useContactStore((s) => s.toggleHideMessage)
  const sessionNotes = useContactStore((s) => s.sessionNotes)
  const setSessionNote = useContactStore((s) => s.setSessionNote)
  const setSessionName = useContactStore((s) => s.setSessionName)
  const [showBookmarked, setShowBookmarked] = useState(false)
  const [senderFilter, setSenderFilter] = useState<string | null>(null)
  const [timeFilter, setTimeFilter] = useState<number | null>(null) // cutoff timestamp
  const [customRange, setCustomRange] = useState<[number, number] | null>(null)
  const [hourRange, setHourRange] = useState<[number, number] | null>(null)
  const [sentReceivedFilter, setSentReceivedFilter] = useState<'all' | 'sent' | 'received'>('all')
  const [showHiddenMessages, setShowHiddenMessages] = useState(false)
  const [showLinksOnly, setShowLinksOnly] = useState(false)
  const [messageLengthFilter, setMessageLengthFilter] = useState<'all' | 'short' | 'medium' | 'long'>('all')
  const [autoScrollNewest, setAutoScrollNewest] = useState(() => {
    try { return localStorage.getItem('wechat-viewer-autoscroll-newest') === 'true' } catch { return false }
  })
  const [showTypeBadges, setShowTypeBadges] = useState(() => {
    try { return localStorage.getItem('wechat-viewer-show-type-badges') === 'true' } catch { return false }
  })
  const [wordWrap, setWordWrap] = useState(() => {
    try { return localStorage.getItem('wechat-viewer-word-wrap') !== 'false' } catch { return true }
  })
  const [hideMedia, setHideMedia] = useState(() => {
    try { return localStorage.getItem('wechat-viewer-hide-media') === 'true' } catch { return false }
  })
  const [showCustomRange, setShowCustomRange] = useState(false)
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')

  const filteredMessages = useMemo(() => {
    let result = messages
    if (typeFilter.size > 0) result = result.filter((m) => typeFilter.has(m.type))
    if (showBookmarked) result = result.filter((m) => bookmarkedIds.includes(m.id))
    if (senderFilter) result = result.filter((m) => m.senderName === senderFilter)
    if (timeFilter !== null) result = result.filter((m) => m.timestamp >= timeFilter)
    if (customRange !== null) result = result.filter((m) => m.timestamp >= customRange[0] && m.timestamp <= customRange[1])
    if (hourRange !== null) result = result.filter((m) => {
      const hour = new Date(m.timestamp * 1000).getHours()
      return hour >= hourRange[0] && hour < hourRange[1]
    })
    if (sentReceivedFilter === 'sent') result = result.filter((m) => m.isSent)
    if (sentReceivedFilter === 'received') result = result.filter((m) => !m.isSent)
    if (!showHiddenMessages) result = result.filter((m) => !hiddenMessageIds.includes(m.id))
    if (showLinksOnly) result = result.filter((m) => {
      const text = m.content || m.displayText || ''
      return /https?:\/\/[^\s]+/.test(text)
    })
    if (messageLengthFilter !== 'all') {
      result = result.filter((m) => {
        const len = (m.content || m.displayText || '').length
        if (messageLengthFilter === 'short') return len < 50
        if (messageLengthFilter === 'medium') return len >= 50 && len <= 200
        return len > 200
      })
    }
    if (subTypeFilter.size > 0) result = result.filter((m) => subTypeFilter.has(m.subType ?? 0))
    return result
  }, [messages, typeFilter, showBookmarked, bookmarkedIds, senderFilter, timeFilter, customRange, hourRange, sentReceivedFilter, showHiddenMessages, hiddenMessageIds, showLinksOnly, messageLengthFilter, subTypeFilter])

  const typeCounts = useMemo(() => {
    const counts: Record<number, number> = {}
    for (const m of messages) {
      counts[m.type] = (counts[m.type] || 0) + 1
    }
    return counts
  }, [messages])

  const senders = useMemo(() => {
    const counts = new Map<string, number>()
    for (const m of messages) {
      if (m.senderName) {
        counts.set(m.senderName, (counts.get(m.senderName) || 0) + 1)
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [messages])

  const subTypeCounts = useMemo(() => {
    const counts = new Map<number, number>()
    const baseMessages = typeFilter.size > 0 ? messages.filter((m) => typeFilter.has(m.type)) : messages
    for (const m of baseMessages) {
      if (m.subType) {
        counts.set(m.subType, (counts.get(m.subType) || 0) + 1)
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [messages, typeFilter])

  const [stats, setStats] = useState<{ totalCount: number; mediaCount: number; firstTimestamp: number | null; lastTimestamp: number | null } | null>(null)
  const [showContactInfo, setShowContactInfo] = useState(false)
  const [showMediaGallery, setShowMediaGallery] = useState(false)
  const [showStats, setShowStats] = useState(false)
  const [showExport, setShowExport] = useState(false)
  const [showShortcuts, setShowShortcuts] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [timestampFormat, setTimestampFormat] = useState<'off' | 'absolute' | 'relative'>('off')
  const [headerContextMenu, setHeaderContextMenu] = useState<{ x: number; y: number } | null>(null)
  const [emptyAreaContextMenu, setEmptyAreaContextMenu] = useState<{ x: number; y: number } | null>(null)
  const [exporting, setExporting] = useState(false)
  const [exportProgress, setExportProgress] = useState<ExportProgressType | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error'; filePath?: string } | null>(null)
  const cancelJobRef = useRef<string | null>(null)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout>>()
  const jumpedRef = useRef(false)
  const scrollPositionsRef = useRef<Map<string, number>>(new Map())
  const lastReadRef = useRef<Map<string, number>>(new Map())
  const [restoreScrollIndex, setRestoreScrollIndex] = useState<number | null>(null)
  const [lastReadIndex, setLastReadIndex] = useState<number | null>(null)
  const [lastReadJumpVer, setLastReadJumpVer] = useState(0)
  const [firstLastJumpVer, setFirstLastJumpVer] = useState(0)
  const [firstLastJumpIndex, setFirstLastJumpIndex] = useState(0)

  // In-chat search state
  const [typeFilter, setTypeFilter] = useState<Set<number>>(new Set())
  const [subTypeFilter, setSubTypeFilter] = useState<Set<number>>(new Set())
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchCaseSensitive, setSearchCaseSensitive] = useState(false)
  const [searchRegex, setSearchRegex] = useState(false)
  const [currentSearchPos, setCurrentSearchPos] = useState(0)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const statsContainerRef = useRef<HTMLDivElement>(null)
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [jumpDate, setJumpDate] = useState('')
  const [showGoToId, setShowGoToId] = useState(false)
  const [gotoMessageId, setGotoMessageId] = useState('')
  const gotoInputRef = useRef<HTMLInputElement>(null)
  const [jumpPercent, setJumpPercent] = useState('')
  const [jumpPercentTrigger, setJumpPercentTrigger] = useState<number | null>(null)
  const datePickerRef = useRef<HTMLInputElement>(null)
  const [filterBarCollapsed, setFilterBarCollapsed] = useState(false)
  const [editingNote, setEditingNote] = useState(false)
  const [noteDraft, setNoteDraft] = useState('')
  const totalChars = useMemo(() => {
    let chars = 0
    let words = 0
    for (const m of messages) {
      const text = m.content || m.displayText || ''
      chars += text.length
      words += text.split(/\s+/).filter(Boolean).length
    }
    return { chars, words }
  }, [messages])

  const bookmarkCount = useMemo(() => {
    let count = 0
    for (const m of messages) {
      if (bookmarkedIds.includes(m.id)) count++
    }
    return count
  }, [messages, bookmarkedIds])

  const note = sessionNotes[sessionId] || ''
  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [exportMessageIds, setExportMessageIds] = useState<string[] | undefined>(undefined)
  const [jumpToUnreadTrigger, setJumpToUnreadTrigger] = useState(0)
  const [bookmarkNavPos, setBookmarkNavPos] = useState<number>(-1)
  const [bookmarkJumpVer, setBookmarkJumpVer] = useState(0)
  const [randomJumpIndex, setRandomJumpIndex] = useState<number>(-1)
  const [randomJumpVer, setRandomJumpVer] = useState(0)

  const bookmarkIndices = useMemo(() => {
    const indices: number[] = []
    for (let i = 0; i < filteredMessages.length; i++) {
      if (bookmarkedIds.includes(filteredMessages[i].id)) {
        indices.push(i)
      }
    }
    return indices
  }, [filteredMessages, bookmarkedIds])

  const handleRandomJump = useCallback(() => {
    if (filteredMessages.length === 0) return
    const idx = Math.floor(Math.random() * filteredMessages.length)
    setRandomJumpIndex(idx)
    setRandomJumpVer((v) => v + 1)
  }, [filteredMessages.length])

  const handleJumpToLastRead = useCallback(() => {
    if (lastReadIndex === null) return
    setLastReadJumpVer((v) => v + 1)
    setLastReadIndex(null)
  }, [lastReadIndex])

  const handleJumpToFirst = useCallback(() => {
    if (filteredMessages.length === 0) return
    setFirstLastJumpIndex(0)
    setFirstLastJumpVer((v) => v + 1)
  }, [filteredMessages.length])

  const handleJumpToLast = useCallback(() => {
    if (filteredMessages.length === 0) return
    setFirstLastJumpIndex(filteredMessages.length - 1)
    setFirstLastJumpVer((v) => v + 1)
  }, [filteredMessages.length])

  const handlePrevDay = useCallback(() => {
    if (filteredMessages.length === 0) return
    const currentIdx = scrollPositionsRef.current.get(sessionId) ?? filteredMessages.length - 1
    const currentDate = new Date(filteredMessages[Math.min(currentIdx, filteredMessages.length - 1)].timestamp * 1000)
    currentDate.setHours(0, 0, 0, 0)
    for (let i = Math.min(currentIdx, filteredMessages.length - 1) - 1; i >= 0; i--) {
      const d = new Date(filteredMessages[i].timestamp * 1000)
      d.setHours(0, 0, 0, 0)
      if (d.getTime() < currentDate.getTime()) {
        setFirstLastJumpIndex(i)
        setFirstLastJumpVer((v) => v + 1)
        return
      }
    }
  }, [filteredMessages, sessionId])

  const handleNextDay = useCallback(() => {
    if (filteredMessages.length === 0) return
    const currentIdx = scrollPositionsRef.current.get(sessionId) ?? 0
    const currentDate = new Date(filteredMessages[currentIdx].timestamp * 1000)
    currentDate.setHours(0, 0, 0, 0)
    for (let i = currentIdx + 1; i < filteredMessages.length; i++) {
      const d = new Date(filteredMessages[i].timestamp * 1000)
      d.setHours(0, 0, 0, 0)
      if (d.getTime() > currentDate.getTime()) {
        setFirstLastJumpIndex(i)
        setFirstLastJumpVer((v) => v + 1)
        return
      }
    }
  }, [filteredMessages, sessionId])

  const handleGoToMessageId = useCallback(() => {
    const id = gotoMessageId.trim()
    if (!id) return
    setShowGoToId(false)
    setGotoMessageId('')
    jumpToMessage(id)
  }, [gotoMessageId, jumpToMessage])

  const handleExportVisible = useCallback(() => {
    if (filteredMessages.length === 0) return
    const showToast = useAppStore.getState().showToast
    const lines: string[] = []
    for (const msg of filteredMessages) {
      const ts = new Date(msg.timestamp * 1000).toISOString().replace('T', ' ').slice(0, 19)
      const sender = msg.senderName || (msg.isSent ? 'Me' : 'Unknown')
      const content = msg.content || msg.displayText || `[Type ${msg.type}]`
      lines.push(`[${ts}] ${sender}: ${content}`)
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `chat-export-${sessionId.slice(0, 8)}.txt`
    a.click()
    URL.revokeObjectURL(url)
    showToast(`Exported ${filteredMessages.length} messages`)
  }, [filteredMessages, sessionId])

  const goToNextBookmark = useCallback(() => {
    if (bookmarkIndices.length === 0) return
    const current = bookmarkNavPos >= 0 ? bookmarkNavPos : -1
    let nextIdx = 0
    for (const idx of bookmarkIndices) {
      if (idx > current) { nextIdx = idx; break }
    }
    setBookmarkNavPos(nextIdx)
    setBookmarkJumpVer((v) => v + 1)
  }, [bookmarkIndices, bookmarkNavPos])

  const goToPrevBookmark = useCallback(() => {
    if (bookmarkIndices.length === 0) return
    const current = bookmarkNavPos >= 0 ? bookmarkNavPos : filteredMessages.length
    let prevIdx = bookmarkIndices[bookmarkIndices.length - 1]
    for (let i = bookmarkIndices.length - 1; i >= 0; i--) {
      if (bookmarkIndices[i] < current) { prevIdx = bookmarkIndices[i]; break }
    }
    setBookmarkNavPos(prevIdx)
    setBookmarkJumpVer((v) => v + 1)
  }, [bookmarkIndices, bookmarkNavPos, filteredMessages.length])

  const lastSelectIndexRef = useRef<number>(-1)

  const toggleSelect = useCallback((msgId: string, msgIndex?: number, shiftKey?: boolean) => {
    if (shiftKey && msgIndex !== undefined && lastSelectIndexRef.current >= 0) {
      const start = Math.min(lastSelectIndexRef.current, msgIndex)
      const end = Math.max(lastSelectIndexRef.current, msgIndex)
      setSelectedIds((prev) => {
        const next = new Set(prev)
        for (let i = start; i <= end; i++) {
          if (filteredMessages[i]) next.add(filteredMessages[i].id)
        }
        return next
      })
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev)
        if (next.has(msgId)) next.delete(msgId)
        else next.add(msgId)
        return next
      })
    }
    if (msgIndex !== undefined) lastSelectIndexRef.current = msgIndex
  }, [filteredMessages])

  const allVisibleSelected = useMemo(() => {
    if (filteredMessages.length === 0) return false
    return filteredMessages.every((m) => selectedIds.has(m.id))
  }, [filteredMessages, selectedIds])

  const handleSelectAll = useCallback(() => {
    if (allVisibleSelected) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(filteredMessages.map((m) => m.id)))
    }
  }, [filteredMessages, allVisibleSelected])

  const selectByType = useCallback((type: number) => {
    setSelectedIds(new Set(filteredMessages.filter((m) => m.type === type).map((m) => m.id)))
  }, [filteredMessages])

  // Type breakdown of filtered messages for select-by-type
  const selectedStats = useMemo(() => {
    let chars = 0
    let words = 0
    const typeCounts: Record<number, number> = {}
    for (const m of messages) {
      if (selectedIds.has(m.id)) {
        const text = m.content || m.displayText || ''
        chars += text.length
        words += text.split(/\s+/).filter(Boolean).length
        typeCounts[m.type] = (typeCounts[m.type] || 0) + 1
      }
    }
    return { chars, words, typeCounts }
  }, [messages, selectedIds])

  const filteredTypeCounts = useMemo(() => {
    const counts: Record<number, number> = {}
    for (const m of filteredMessages) {
      counts[m.type] = (counts[m.type] || 0) + 1
    }
    return counts
  }, [filteredMessages])

  const showToast = useCallback((message: string, type: 'success' | 'error', filePath?: string) => {
    setToast({ message, type, filePath })
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => setToast(null), 4000)
  }, [])

  const handleHeaderContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    setHeaderContextMenu({ x: e.clientX, y: e.clientY })
  }, [])

  const handleHeaderCopyName = useCallback(() => {
    navigator.clipboard.writeText(displayName).then(() => showToast('Copied', 'success')).catch(() => {})
  }, [displayName, showToast])

  const handleHeaderCopyId = useCallback(() => {
    navigator.clipboard.writeText(sessionId).then(() => showToast('Copied', 'success')).catch(() => {})
  }, [sessionId, showToast])

  const handleHeaderRename = useCallback(() => {
    const newName = window.prompt('Rename session:', customName || displayName)
    if (newName !== null) {
      setSessionName(sessionId, newName.trim() ? newName.trim() : '')
    }
  }, [sessionId, displayName, customName, setSessionName])

  const LABEL_COLORS = ['#EF4444', '#F59E0B', '#10B981', '#3B82F6', '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16', '#F97316', '#6366F1']

  const handleCopySummary = useCallback(() => {
    const parts: string[] = [`Chat with ${displayName}`]
    if (stats) {
      parts.push(`${stats.totalCount.toLocaleString()} messages`)
    } else {
      parts.push(`${total.toLocaleString()} messages`)
    }
    if (totalChars.chars > 0) parts.push(`${totalChars.chars.toLocaleString()} chars`)
    if (totalChars.words > 0) parts.push(`${totalChars.words.toLocaleString()} words`)
    if (stats && stats.mediaCount > 0) parts.push(`${stats.mediaCount} media`)
    if (bookmarkCount > 0) parts.push(`${bookmarkCount} bookmarked`)
    if (stats?.firstTimestamp && stats?.lastTimestamp) {
      parts.push(`${formatDateShort(stats.firstTimestamp)} ~ ${formatDateShort(stats.lastTimestamp)}`)
    }
    navigator.clipboard.writeText(parts.join(' · ')).then(() => showToast('Copied', 'success')).catch(() => {})
  }, [displayName, stats, total, totalChars, bookmarkCount, showToast])

  const headerContextItems = [
    { label: 'Copy Name', onClick: handleHeaderCopyName },
    { label: 'Copy Session ID', onClick: handleHeaderCopyId },
    { label: 'Copy Summary', onClick: handleCopySummary },
    { label: customName ? 'Edit Name' : 'Rename', onClick: handleHeaderRename },
    ...(sessionColor
      ? [{ label: 'Clear Color', onClick: () => setSessionColor(sessionId, '') }]
      : []),
    ...LABEL_COLORS.map((c) => ({
      label: `${sessionColor === c ? '✓ ' : ''}● Color`,
      onClick: () => setSessionColor(sessionId, c)
    }))
  ]

  const handleEmptyAreaContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    setEmptyAreaContextMenu({ x: e.clientX, y: e.clientY })
  }, [])

  const emptyAreaContextItems = [
    { label: 'Copy All Messages', onClick: handleCopyAll },
    { label: 'Export Chat', onClick: () => setShowExport(true) },
    ...(typeFilter.size > 0 || showBookmarked || senderFilter || timeFilter !== null || customRange !== null || hourRange !== null || sentReceivedFilter !== 'all' || showHiddenMessages || showLinksOnly || messageLengthFilter !== 'all' || subTypeFilter.size > 0
      ? [{ label: 'Clear All Filters', onClick: () => { setTypeFilter(new Set()); setShowBookmarked(false); setSenderFilter(null); setTimeFilter(null); setCustomRange(null); setCustomStart(''); setCustomEnd(''); setHourRange(null); setSentReceivedFilter('all'); setShowHiddenMessages(false); setShowLinksOnly(false); setMessageLengthFilter('all'); setSubTypeFilter(new Set()) } }]
      : []),
    { label: 'Jump to Date...', onClick: () => { setShowDatePicker(true); setJumpDate('') } },
    { label: selectMode ? 'Exit Select Mode' : 'Select Messages', onClick: () => { setSelectMode(!selectMode); setSelectedIds(new Set()) } }
  ]

  useEffect(() => {
    const saved = autoScrollNewest ? Number.MAX_SAFE_INTEGER : scrollPositionsRef.current.get(sessionId) ?? null
    setRestoreScrollIndex(saved)
    setLastReadIndex(lastReadRef.current.get(sessionId) ?? null)
    setSubTypeFilter(new Set())
    reset()
    jumpedRef.current = false
    loadMessages()
  }, [sessionId])

  // Auto mark as read when opening a conversation
  useEffect(() => {
    if (session && session.unreadCount > 0) {
      markAsRead(sessionId)
    }
  }, [sessionId, session?.unreadCount, markAsRead])

  // Handle pending export from sidebar context menu
  useEffect(() => {
    if (pendingExportSessionId === sessionId && messages.length > 0) {
      setPendingExportSessionId(null)
      setShowExport(true)
    }
  }, [pendingExportSessionId, sessionId, messages.length, setPendingExportSessionId])

  useEffect(() => {
    if (!targetMessageId || jumpedRef.current) return
    jumpedRef.current = true
    jumpToMessage(targetMessageId)
  }, [targetMessageId, jumpToMessage])

  useEffect(() => {
    if (!highlightMessageId && jumpedRef.current && onTargetMessageRendered) {
      onTargetMessageRendered()
    }
  }, [highlightMessageId, onTargetMessageRendered])

  useEffect(() => {
    window.wechatAPI.getSessionStats(sessionId).then(setStats).catch(() => setStats(null))
  }, [sessionId])

  // Close stats popover on outside click
  useEffect(() => {
    if (!showStats) return
    const handleClick = (e: MouseEvent) => {
      if (statsContainerRef.current && !statsContainerRef.current.contains(e.target as Node)) {
        setShowStats(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [showStats])

  // Reset percentage jump trigger after it fires
  useEffect(() => {
    if (jumpPercentTrigger === null) return
    const t = setTimeout(() => setJumpPercentTrigger(null), 200)
    return () => clearTimeout(t)
  }, [jumpPercentTrigger])

  // Update window title
  useEffect(() => {
    document.title = displayName !== 'Chat' ? `${displayName} - WeChat Chat Viewer` : 'WeChat Chat Viewer'
    return () => { document.title = 'WeChat Chat Viewer' }
  }, [displayName])

  useEffect(() => {
    const unsub = window.wechatAPI.onExportProgress((progress) => {
      setExportProgress(progress)
      cancelJobRef.current = progress.jobId
    })
    return unsub
  }, [])

  // Ctrl+F to open in-chat search, Ctrl+E for export, Ctrl+G for media gallery
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'g') {
        e.preventDefault()
        if (stats && stats.mediaCount > 0) setShowMediaGallery(true)
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
        e.preventDefault()
        setSearchOpen(true)
        setSearchQuery('')
        setCurrentSearchPos(0)
        setTimeout(() => searchInputRef.current?.focus(), 0)
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'e') {
        e.preventDefault()
        setShowExport(true)
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'b') {
        e.preventDefault()
        toggleSidebar()
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'w') {
        e.preventDefault()
        setSelectedSessionId(null)
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === 'a') {
        if (selectMode) {
          e.preventDefault()
          handleSelectAll()
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'A') {
        e.preventDefault()
        setSelectMode((prev) => {
          if (prev) setSelectedIds(new Set())
          return !prev
        })
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'B') {
        e.preventDefault()
        if (bookmarkedIds.length > 0) setShowBookmarked((prev) => !prev)
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'R') {
        e.preventDefault()
        handleRandomJump()
      }
      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const target = e.target as HTMLElement
        if (target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA') {
          e.preventDefault()
          setShowShortcuts((prev) => !prev)
        }
      }
      if (e.key === 'F11') {
        e.preventDefault()
        setIsFullscreen((prev) => !prev)
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'd') {
        if (searchMatchIndices.length > 0 && currentSearchPos >= 0) {
          e.preventDefault()
          const idx = searchMatchIndices[currentSearchPos]
          if (idx !== undefined && idx < messages.length) {
            toggleBookmark(messages[idx].id)
          }
        }
      }
      if (e.key === 'Escape') {
        if (isFullscreen) {
          e.preventDefault()
          e.stopPropagation()
          setIsFullscreen(false)
        } else if (selectMode) {
          e.preventDefault()
          e.stopPropagation()
          setSelectMode(false)
          setSelectedIds(new Set())
        } else if (searchOpen) {
          e.preventDefault()
          e.stopPropagation()
          closeSearch()
        }
      }
      // Alt+Left/Right for session history navigation
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          navigateBack()
          return
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault()
          navigateForward()
          return
        }
      }
      // Alt+M: toggle media-only filter
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key === 'm') {
        const target = e.target as HTMLElement
        if (target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA') {
          e.preventDefault()
          const MEDIA_TYPES = [MessageType.IMAGE, MessageType.VIDEO, MessageType.VOICE, MessageType.EMOJI, MessageType.FILE_LINK_QUOTE]
          setTypeFilter((prev) => {
            const allMedia = MEDIA_TYPES.every((t) => prev.has(t))
            if (allMedia) {
              const next = new Set(prev)
              for (const t of MEDIA_TYPES) next.delete(t)
              return next
            }
            return new Set(MEDIA_TYPES)
          })
        }
      }
      // Alt+number for type filter toggles
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const target = e.target as HTMLElement
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return
        const typeMap: Record<string, number> = { '1': 1, '2': 3, '3': 43, '4': 34, '5': 47 }
        if (e.key === '0') {
          e.preventDefault()
          setTypeFilter(new Set())
        } else if (e.key === '6') {
          e.preventDefault()
          setSentReceivedFilter((prev) => prev === 'all' ? 'sent' : prev === 'sent' ? 'received' : 'all')
        } else if (e.key === 'h' || e.key === 'H') {
          if (hiddenMessageIds.length > 0) {
            e.preventDefault()
            setShowHiddenMessages((prev) => !prev)
          }
        } else if (e.key === 'l' || e.key === 'L') {
          e.preventDefault()
          setShowLinksOnly((prev) => !prev)
        } else if (e.key === 'k' || e.key === 'K') {
          e.preventDefault()
          setMessageLengthFilter((prev) => prev === 'all' ? 'short' : prev === 'short' ? 'medium' : prev === 'medium' ? 'long' : 'all')
        } else if (typeMap[e.key] !== undefined) {
          e.preventDefault()
          const type = typeMap[e.key]
          setTypeFilter((prev) => {
            const next = new Set(prev)
            if (next.has(type)) next.delete(type)
            else next.add(type)
            return next
          })
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [searchQuery, searchOpen, selectMode, closeSearch, stats, handleSelectAll, setSelectedSessionId, bookmarkedIds, handleRandomJump, hiddenMessageIds, toggleBookmark, messages, isFullscreen, navigateBack, navigateForward, toggleSidebar, sentReceivedFilter, showHiddenMessages])

  // Compute match indices whenever search query or messages change
  const searchMatchIndices = useMemo(() => {
    if (!searchQuery.trim()) return []
    const indices: number[] = []
    let regex: RegExp | null = null
    if (searchRegex) {
      try {
        regex = new RegExp(searchQuery, searchCaseSensitive ? 'g' : 'gi')
      } catch {
        return []
      }
    }
    const q = (!searchRegex && !searchCaseSensitive) ? searchQuery.toLowerCase() : searchQuery
    for (let i = 0; i < messages.length; i++) {
      const m = messages[i]
      const text = m.content || m.displayText || ''
      if (regex) {
        if (regex.test(text)) indices.push(i)
      } else if (searchCaseSensitive) {
        if (text.includes(q)) indices.push(i)
      } else {
        if (text.toLowerCase().includes(q)) indices.push(i)
      }
    }
    return indices
  }, [messages, searchQuery, searchCaseSensitive, searchRegex])

  // Reset position when query changes
  useEffect(() => {
    setCurrentSearchPos(0)
  }, [searchQuery])

  const goToNextMatch = useCallback(() => {
    if (searchMatchIndices.length === 0) return
    setCurrentSearchPos((p) =>
      p >= searchMatchIndices.length - 1 ? 0 : p + 1
    )
  }, [searchMatchIndices.length])

  const goToPrevMatch = useCallback(() => {
    if (searchMatchIndices.length === 0) return
    setCurrentSearchPos((p) =>
      p <= 0 ? searchMatchIndices.length - 1 : p - 1
    )
  }, [searchMatchIndices.length])

  const closeSearch = useCallback(() => {
    setSearchOpen(false)
    setSearchQuery('')
    setSearchCaseSensitive(false)
    setSearchRegex(false)
    setCurrentSearchPos(0)
  }, [])

  const formatDateInput = (d: Date): string => {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  }

  const handleDateJump = useCallback(() => {
    if (!jumpDate) return
    const ts = Math.floor(new Date(jumpDate).getTime() / 1000)
    jumpToDate(ts)
    setShowDatePicker(false)
    setJumpDate('')
  }, [jumpDate, jumpToDate])

  const handlePercentJump = useCallback(() => {
    const pct = parseFloat(jumpPercent)
    if (isNaN(pct) || pct < 0 || pct > 100) return
    setJumpPercentTrigger(pct)
    setShowDatePicker(false)
    setJumpPercent('')
  }, [jumpPercent])

  const handleDatePreset = useCallback((d: Date) => {
    const dateStr = formatDateInput(d)
    setJumpDate(dateStr)
    // No need to set showDatePicker to false here — the Go button will handle it
  }, [])

  const handleSearchKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (e.shiftKey) goToPrevMatch()
      else goToNextMatch()
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      closeSearch()
    }
  }, [goToNextMatch, goToPrevMatch, closeSearch])

  const handleExport = useCallback(async (format: ExportFormat, outputPath: string, timeRange?: [number, number], messageTypes?: number[], messageIds?: string[]): Promise<void> => {
    setExporting(true)
    setExportProgress(null)
    cancelJobRef.current = null
    try {
      const result = await window.wechatAPI.exportChat({ sessionId, format, outputPath, timeRange, messageTypes, messageIds })
      if (result.success) {
        showToast(`Exported to ${result.filePath}`, 'success', result.filePath)
      } else {
        showToast(result.filePath || 'Export failed', 'error')
      }
    } catch (e) {
      showToast(String(e), 'error')
    } finally {
      setExporting(false)
      setExportProgress(null)
      cancelJobRef.current = null
    }
  }, [sessionId, showToast])

  const handleCancelExport = useCallback(async (): Promise<void> => {
    if (cancelJobRef.current) {
      await window.wechatAPI.cancelExport(cancelJobRef.current)
      showToast('Export cancelled', 'error')
    }
    setExporting(false)
    setExportProgress(null)
    cancelJobRef.current = null
  }, [showToast])

  const handleScrollIndexChange = useCallback((index: number) => {
    if (index >= 0) {
      scrollPositionsRef.current.set(sessionId, index)
      if (!lastReadRef.current.has(sessionId) || index > (lastReadRef.current.get(sessionId) ?? 0)) {
        lastReadRef.current.set(sessionId, index)
      }
    }
  }, [sessionId])

  const handleReload = useCallback(() => {
    reset()
    if (autoScrollNewest) setRestoreScrollIndex(Number.MAX_SAFE_INTEGER)
    loadMessages()
    showToast('Reloading messages...', 'success')
  }, [reset, loadMessages, showToast, autoScrollNewest])

  const handleAddToNote = useCallback((text: string) => {
    const existing = sessionNotes[sessionId] || ''
    const newNote = existing ? existing + '\n' + text : text
    setSessionNote(sessionId, newNote)
  }, [sessionId, sessionNotes, setSessionNote])

  const handleFilterBySender = useCallback((senderName: string) => {
    setSenderFilter(senderFilter === senderName ? null : senderName)
  }, [senderFilter])

  const handleHideMessage = useCallback((messageId: string) => {
    toggleHideMessage(messageId)
    const isNowHidden = !hiddenMessageIds.includes(messageId)
    showToast(isNowHidden ? 'Message hidden' : 'Message unhidden', 'success')
  }, [toggleHideMessage, hiddenMessageIds, showToast])

  const handleDateFilter = useCallback((timestamp: number) => {
    const d = new Date(timestamp * 1000)
    d.setHours(0, 0, 0, 0)
    setTimeFilter(Math.floor(d.getTime() / 1000))
  }, [])

  const selectedBookmarkState = useMemo(() => {
    if (selectedIds.size === 0) return 'none'
    let bookmarked = 0
    for (const id of selectedIds) {
      if (bookmarkedIds.includes(id)) bookmarked++
    }
    if (bookmarked === 0) return 'none'
    if (bookmarked === selectedIds.size) return 'all'
    return 'mixed'
  }, [selectedIds, bookmarkedIds])

  const handleBulkBookmark = useCallback(() => {
    for (const id of selectedIds) {
      if (!bookmarkedIds.includes(id)) toggleBookmark(id)
    }
    showToast(`Bookmarked ${selectedIds.size} message${selectedIds.size !== 1 ? 's' : ''}`, 'success')
  }, [selectedIds, bookmarkedIds, toggleBookmark, showToast])

  const handleBulkUnbookmark = useCallback(() => {
    for (const id of selectedIds) {
      if (bookmarkedIds.includes(id)) toggleBookmark(id)
    }
    showToast(`Unbookmarked ${selectedIds.size} message${selectedIds.size !== 1 ? 's' : ''}`, 'success')
  }, [selectedIds, bookmarkedIds, toggleBookmark, showToast])

  const handleCopySelectedAsMd = useCallback(() => {
    const selected = messages.filter((m) => selectedIds.has(m.id))
    const lines: string[] = []
    for (const m of selected) {
      const ts = new Date(m.timestamp * 1000).toISOString().replace('T', ' ').slice(0, 19)
      const sender = m.senderName || (m.isSent ? 'Me' : 'Other')
      const text = (m.content || m.displayText || `[${m.type}]`)
        .replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\*/g, '\\*')
        .replace(/_/g, '\\_').replace(/\[/g, '\\[').replace(/\]/g, '\\]')
        .replace(/</g, '&lt;').replace(/>/g, '&gt;')
      lines.push(`- \`${ts}\` **${sender}**: ${text}`)
    }
    navigator.clipboard.writeText(lines.join('\n')).then(
      () => {
        showToast(`Copied ${lines.length.toLocaleString()} messages as Markdown`, 'success')
        setSelectMode(false)
        setSelectedIds(new Set())
      },
      () => showToast('Failed to copy', 'error')
    )
  }, [messages, selectedIds, showToast])

  const handleCopySelectedAsTable = useCallback(() => {
    const selected = messages.filter((m) => selectedIds.has(m.id))
    const lines: string[] = ['Timestamp\tSender\tType\tContent']
    for (const m of selected) {
      const ts = new Date(m.timestamp * 1000).toISOString().replace('T', ' ').slice(0, 19)
      const sender = m.senderName || (m.isSent ? 'Me' : 'Other')
      const type = TYPE_FILTER_LABELS[m.type] || `Type ${m.type}`
      const text = (m.content || m.displayText || '').replace(/\t/g, ' ').replace(/\n/g, '  ')
      lines.push(`${ts}\t${sender}\t${type}\t${text}`)
    }
    navigator.clipboard.writeText(lines.join('\n')).then(
      () => {
        showToast(`Copied ${lines.length - 1} messages as table`, 'success')
        setSelectMode(false)
        setSelectedIds(new Set())
      },
      () => showToast('Failed to copy', 'error')
    )
  }, [messages, selectedIds, showToast])

  const handleCopySelected = useCallback(() => {
    const selected = messages.filter((m) => selectedIds.has(m.id))
    const lines: string[] = []
    for (const m of selected) {
      const ts = new Date(m.timestamp * 1000).toLocaleString()
      const sender = m.senderName || (m.isSent ? 'Me' : '')
      const text = m.content || m.displayText || `[${m.type}]`
      if (sender) {
        lines.push(`[${ts}] ${sender}: ${text}`)
      } else {
        lines.push(`[${ts}] ${text}`)
      }
    }
    navigator.clipboard.writeText(lines.join('\n')).then(
      () => {
        showToast(`Copied ${lines.length.toLocaleString()} messages`, 'success')
        setSelectMode(false)
        setSelectedIds(new Set())
      },
      () => showToast('Failed to copy', 'error')
    )
  }, [messages, selectedIds, showToast])

  const handleCopyAll = useCallback(() => {
    const lines: string[] = []
    for (const m of filteredMessages) {
      const ts = new Date(m.timestamp * 1000).toLocaleString()
      const sender = m.senderName || (m.isSent ? 'Me' : '')
      const text = m.content || m.displayText || `[${m.type}]`
      if (sender) {
        lines.push(`[${ts}] ${sender}: ${text}`)
      } else {
        lines.push(`[${ts}] ${text}`)
      }
    }
    navigator.clipboard.writeText(lines.join('\n')).then(
      () => showToast(`Copied ${lines.length.toLocaleString()} messages`, 'success'),
      () => showToast('Failed to copy', 'error')
    )
  }, [filteredMessages, showToast])

  const handleCopyAllAsJson = useCallback(() => {
    const arr = filteredMessages.map((m) => ({
      id: m.id,
      serverId: m.serverId,
      timestamp: new Date(m.timestamp * 1000).toISOString(),
      senderName: m.senderName || (m.isSent ? 'Me' : 'Unknown'),
      isSent: m.isSent,
      type: m.type,
      subType: m.subType,
      content: m.content || m.displayText || ''
    }))
    navigator.clipboard.writeText(JSON.stringify(arr, null, 2)).then(
      () => showToast(`Copied ${arr.length} messages as JSON`),
      () => showToast('Failed to copy', 'error')
    )
  }, [filteredMessages, showToast])

  const handleExportSelected = useCallback(() => {
    const selected = messages.filter((m) => selectedIds.has(m.id))
    if (selected.length === 0) return
    const lines: string[] = []
    for (const m of selected) {
      const ts = new Date(m.timestamp * 1000).toISOString().replace('T', ' ').slice(0, 19)
      const sender = m.senderName || (m.isSent ? 'Me' : 'Unknown')
      const content = m.content || m.displayText || `[Type ${m.type}]`
      lines.push(`[${ts}] ${sender}: ${content}`)
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `chat-msgs-${sessionId.slice(0, 8)}.txt`
    a.click()
    URL.revokeObjectURL(url)
    showToast(`Exported ${selected.length} messages`)
  }, [messages, selectedIds, sessionId, showToast])

  const isSearchActive = searchOpen

  return (
    <div className={`flex-1 flex flex-col overflow-hidden ${isFullscreen ? 'fixed inset-0 z-50 bg-white dark:bg-gray-900' : ''}`}>
      {/* Chat header */}
      <div className={`flex items-center gap-3 px-4 py-3 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 ${isFullscreen ? 'shadow-sm' : ''}`}>
        {isFullscreen && (
          <button
            onClick={() => setIsFullscreen(false)}
            className="px-2.5 py-0.5 text-[10px] bg-wechat-green text-white rounded hover:bg-emerald-600 transition-colors shrink-0"
            title="Exit fullscreen (F11)"
          >
            Exit fullscreen
          </button>
        )}
        <button
          onClick={() => setSelectedSessionId(null)}
          className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
        <div className="flex-1 relative">
          <button
            onClick={() => setShowContactInfo(!showContactInfo)}
            onContextMenu={handleHeaderContextMenu}
            onDoubleClick={handleHeaderRename}
            className="font-medium text-sm flex items-center gap-1.5 hover:text-wechat-green transition-colors"
          >
            {isGroup && (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#3B82F6" strokeWidth="2">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            )}
            {sessionColor && (
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: sessionColor }} />
            )}
            {session?.isPinned && (
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" className="text-gray-400 shrink-0">
                <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
              </svg>
            )}
            {session?.isMuted && (
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-gray-400 shrink-0">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            )}
            {displayName}
          </button>
          {showContactInfo && (
            <ContactInfoPopover
              userName={session?.contactId || sessionId}
              isGroup={isGroup}
              talkerId={parseInt(sessionId, 10) || undefined}
              lastMessageTime={session?.lastMessageTime}
              onClose={() => setShowContactInfo(false)}
            />
          )}
          <p className="text-xs text-gray-500">
            {isGroup && session?.memberCount ? `${session.memberCount} members · ` : ''}
            {stats ? (
              <>
                {stats.totalCount} messages
                {totalChars.chars > 0 && ` · ${totalChars.chars.toLocaleString()} chars`}
                {totalChars.words > 0 && ` · ${totalChars.words.toLocaleString()} words`}
                {stats.mediaCount > 0 && ` · ${stats.mediaCount} media`}
                {bookmarkCount > 0 && ` · ${bookmarkCount} bookmarked`}
                {stats.firstTimestamp && stats.lastTimestamp && (
                  <> · {formatDateShort(stats.firstTimestamp)} ~ {formatDateShort(stats.lastTimestamp)} {formatDuration(stats.firstTimestamp, stats.lastTimestamp)}</>
                )}
                {stats.lastTimestamp && (
                  <span className="text-gray-400 ml-1">
                    · last {formatRelativeTimeShort(stats.lastTimestamp)}
                  </span>
                )}
              </>
            ) : (
              `${total} messages${totalChars.chars > 0 ? ` · ${totalChars.chars.toLocaleString()} chars` : ''}${totalChars.words > 0 ? ` · ${totalChars.words.toLocaleString()} words` : ''}${bookmarkCount > 0 ? ` · ${bookmarkCount} bookmarked` : ''}`
            )}
          </p>
          {/* Session note */}
          {editingNote ? (
            <div className="flex items-start gap-1 mt-0.5">
              <textarea
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault()
                    setSessionNote(sessionId, noteDraft)
                    setEditingNote(false)
                  }
                  if (e.key === 'Escape') { setEditingNote(false) }
                }}
                onBlur={() => { setSessionNote(sessionId, noteDraft); setEditingNote(false) }}
                placeholder="Add a note... (Ctrl+Enter to save)"
                className="flex-1 px-1.5 py-0.5 text-[11px] bg-gray-100 dark:bg-gray-700 rounded border-none outline-none focus:ring-1 focus:ring-wechat-green resize-none"
                rows={Math.min(noteDraft.split('\n').length, 6)}
                autoFocus
              />
            </div>
          ) : note ? (
            <div className="flex items-start gap-0.5 mt-0.5 group/note">
              <button
                onClick={() => { setNoteDraft(note); setEditingNote(true) }}
                className="flex items-start gap-1 text-[10px] text-yellow-600 dark:text-yellow-400 bg-yellow-50 dark:bg-yellow-900/20 px-1.5 py-0.5 rounded hover:bg-yellow-100 dark:hover:bg-yellow-900/30 transition-colors max-w-[200px]"
                title="Click to edit note"
              >
                <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" className="shrink-0 mt-[1px]">
                  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                </svg>
                <span className="text-left whitespace-pre-line">{note.split('\n')[0]}{note.includes('\n') ? '...' : ''}</span>
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); setSessionNote(sessionId, '') }}
                className="p-0.5 opacity-0 group-hover/note:opacity-100 hover:bg-red-100 dark:hover:bg-red-900/30 rounded transition-all text-gray-400 hover:text-red-500"
                title="Clear note"
              >
                <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
                </svg>
              </button>
            </div>
          ) : (
            <button
              onClick={() => { setNoteDraft(''); setEditingNote(true) }}
              className="flex items-center gap-1 mt-0.5 text-[10px] text-gray-400 hover:text-gray-500 transition-colors"
              title="Add a private note"
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              Note
            </button>
          )}
        </div>
        {session && session.unreadCount > 0 && (
          <>
            <button
              onClick={() => setJumpToUnreadTrigger((n) => n + 1)}
              className="px-2 py-0.5 bg-wechat-green/10 hover:bg-wechat-green/20 text-wechat-green text-[10px] font-medium rounded-full transition-colors shrink-0"
              title="Jump to first unread"
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="inline mr-0.5">
                <polyline points="6 9 12 15 18 9" />
              </svg>
              Unread
            </button>
            <button
              onClick={() => markAsRead(sessionId)}
              className="px-2 py-0.5 bg-red-500 hover:bg-red-600 text-white text-[10px] font-medium rounded-full transition-colors shrink-0"
              title="Mark as read"
            >
              {session.unreadCount > 99 ? '99+' : session.unreadCount}
            </button>
          </>
        )}
        {bookmarkIndices.length > 0 && (
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              onClick={(e) => {
                if (e.ctrlKey || e.metaKey) {
                  if (bookmarkIndices.length === 0) return
                  setBookmarkNavPos(bookmarkIndices[0])
                  setBookmarkJumpVer((v) => v + 1)
                } else {
                  goToPrevBookmark()
                }
              }}
              className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors text-gray-500"
              title="Previous bookmarked message (Ctrl: first)"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
            <span className="text-[10px] text-yellow-600 dark:text-yellow-400 font-medium min-w-[2ch] text-center">
              {bookmarkNavPos >= 0
                ? bookmarkIndices.indexOf(bookmarkNavPos) + 1
                : '-'}/{bookmarkIndices.length}
            </span>
            <button
              onClick={(e) => {
                if (e.ctrlKey || e.metaKey) {
                  if (bookmarkIndices.length === 0) return
                  setBookmarkNavPos(bookmarkIndices[bookmarkIndices.length - 1])
                  setBookmarkJumpVer((v) => v + 1)
                } else {
                  goToNextBookmark()
                }
              }}
              className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors text-gray-500"
              title="Next bookmarked message (Ctrl: last)"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          </div>
        )}
        <div className="relative">
          <button
            onClick={() => { setShowDatePicker(!showDatePicker); setJumpDate('') }}
            className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors text-gray-500"
            title="Jump to date"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
          </button>
          {showDatePicker && (
            <div className="absolute right-0 top-full mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg p-2 z-20">
              <div className="flex items-center gap-1">
                <input
                  ref={datePickerRef}
                  type="date"
                  value={jumpDate}
                  onChange={(e) => setJumpDate(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleDateJump(); if (e.key === 'Escape') setShowDatePicker(false) }}
                  className="px-2 py-1 text-xs bg-gray-100 dark:bg-gray-700 rounded border-none outline-none focus:ring-1 focus:ring-wechat-green"
                />
                <button
                  onClick={handleDateJump}
                  disabled={!jumpDate}
                  className="px-2 py-1 text-xs bg-wechat-green text-white rounded hover:bg-emerald-600 disabled:opacity-50 transition-colors"
                >
                  Go
                </button>
              </div>
              <div className="flex gap-1 mt-2 flex-wrap border-t border-gray-100 dark:border-gray-700 pt-2">
                {/* Percentage jump */}
                <input
                  type="number"
                  value={jumpPercent}
                  onChange={(e) => setJumpPercent(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handlePercentJump() }}
                  placeholder="%"
                  min="0"
                  max="100"
                  className="w-12 px-1.5 py-1 text-[10px] bg-gray-100 dark:bg-gray-700 rounded border-none outline-none focus:ring-1 focus:ring-wechat-green"
                  title="Jump to percentage (0=latest, 100=oldest)"
                />
                <button
                  onClick={handlePercentJump}
                  disabled={!jumpPercent}
                  className="px-2 py-0.5 text-[10px] bg-wechat-green text-white rounded hover:bg-emerald-600 disabled:opacity-50 transition-colors"
                >
                  %
                </button>
              </div>
              <div className="flex gap-1 mt-2 flex-wrap">
                {[
                  { label: 'Today', date: (() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d })() },
                  { label: 'Yesterday', date: (() => { const d = new Date(); d.setDate(d.getDate() - 1); d.setHours(0, 0, 0, 0); return d })() },
                  { label: 'This Week', date: (() => { const d = new Date(); const day = d.getDay(); const diff = d.getDate() - day + (day === 0 ? -6 : 1); d.setDate(diff); d.setHours(0, 0, 0, 0); return d })() },
                  { label: 'This Month', date: (() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d })() },
                  { label: 'Last Month', date: (() => { const d = new Date(); d.setMonth(d.getMonth() - 1); d.setDate(1); d.setHours(0, 0, 0, 0); return d })() },
                  { label: 'This Year', date: (() => { const d = new Date(); d.setMonth(0); d.setDate(1); d.setHours(0, 0, 0, 0); return d })() }
                ].map(({ label, date }) => (
                  <button
                    key={label}
                    onClick={() => handleDatePreset(date)}
                    className="px-2 py-0.5 text-[10px] bg-gray-100 dark:bg-gray-700 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600 rounded transition-colors"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <button
          onClick={handleReload}
          disabled={loading}
          className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors text-gray-500 disabled:opacity-30 disabled:cursor-not-allowed"
          title="Reload messages from database"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={loading ? 'animate-spin' : ''}>
            <polyline points="23 4 23 10 17 10" />
            <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
          </svg>
        </button>
        <button
          onClick={handleRandomJump}
          disabled={filteredMessages.length === 0}
          className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors text-gray-500 disabled:opacity-30 disabled:cursor-not-allowed"
          title="Jump to random message (Ctrl+Shift+R)"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="3" width="18" height="18" rx="4" />
            <circle cx="8" cy="7.5" r="1.2" fill="currentColor" stroke="none" />
            <circle cx="15" cy="7.5" r="1.2" fill="currentColor" stroke="none" />
            <circle cx="8" cy="14" r="1.2" fill="currentColor" stroke="none" />
            <circle cx="15" cy="14" r="1.2" fill="currentColor" stroke="none" />
            <circle cx="11.5" cy="10.5" r="1.2" fill="currentColor" stroke="none" />
          </svg>
        </button>
        {lastReadIndex !== null && lastReadIndex > 0 && (
          <button
            onClick={handleJumpToLastRead}
            className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors text-blue-500"
            title="Jump to last read position"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
              <line x1="12" y1="6" x2="12" y2="2" strokeWidth="3" />
            </svg>
          </button>
        )}
        <button
          onClick={handleJumpToFirst}
          disabled={filteredMessages.length === 0}
          className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors text-gray-500 disabled:opacity-30 disabled:cursor-not-allowed"
          title="Jump to first message"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="11 17 6 12 11 7" />
            <polyline points="18 17 13 12 18 7" />
          </svg>
        </button>
        <button
          onClick={handleJumpToLast}
          disabled={filteredMessages.length === 0}
          className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors text-gray-500 disabled:opacity-30 disabled:cursor-not-allowed"
          title="Jump to last message"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="13 7 18 12 13 17" />
            <polyline points="6 7 11 12 6 17" />
          </svg>
        </button>
        <button
          onClick={handlePrevDay}
          disabled={filteredMessages.length === 0}
          className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors text-gray-500 disabled:opacity-30 disabled:cursor-not-allowed"
          title="Previous day"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="12" y1="3" x2="12" y2="21" />
            <polyline points="5 14 12 21 19 14" />
          </svg>
        </button>
        <button
          onClick={handleNextDay}
          disabled={filteredMessages.length === 0}
          className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors text-gray-500 disabled:opacity-30 disabled:cursor-not-allowed"
          title="Next day"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="12" y1="3" x2="12" y2="21" />
            <polyline points="19 10 12 3 5 10" />
          </svg>
        </button>
        <div className="relative">
          <button
            onClick={() => { setShowGoToId(!showGoToId); setGotoMessageId('') }}
            className={`p-1.5 rounded transition-colors ${showGoToId ? 'bg-wechat-green/10 text-wechat-green' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700'}`}
            title="Go to message by ID"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="15 3 21 3 21 9" />
              <polyline points="9 21 3 21 3 15" />
              <line x1="21" y1="3" x2="14" y2="10" />
              <line x1="3" y1="21" x2="10" y2="14" />
            </svg>
          </button>
          {showGoToId && (
            <div className="absolute right-0 top-full mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg p-2 flex gap-1.5 z-30">
              <input
                ref={gotoInputRef}
                type="text"
                value={gotoMessageId}
                onChange={(e) => setGotoMessageId(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleGoToMessageId(); if (e.key === 'Escape') setShowGoToId(false) }}
                placeholder="Message ID..."
                className="px-2 py-1 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 outline-none focus:border-wechat-green w-40"
                autoFocus
              />
              <button
                onClick={handleGoToMessageId}
                disabled={!gotoMessageId.trim()}
                className="px-2.5 py-1 text-sm bg-wechat-green text-white rounded hover:bg-wechat-green/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Go
              </button>
            </div>
          )}
        </div>
        <button
          onClick={() => {
            if (searchOpen) { closeSearch() }
            else { setSearchOpen(true); setSearchQuery(''); setCurrentSearchPos(0); setTimeout(() => searchInputRef.current?.focus(), 0) }
          }}
          className={`p-1.5 rounded transition-colors ${searchOpen ? 'bg-wechat-green/10 text-wechat-green' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700'}`}
          title="Search in conversation (Ctrl+F)"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </button>
        <div className="relative" ref={statsContainerRef}>
          <button
            onClick={() => setShowStats(!showStats)}
            className={`p-1.5 rounded transition-colors ${showStats ? 'bg-wechat-green/10 text-wechat-green' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700'}`}
            title="Chat statistics"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="20" x2="18" y2="10" />
              <line x1="12" y1="20" x2="12" y2="4" />
              <line x1="6" y1="20" x2="6" y2="14" />
            </svg>
          </button>
          {showStats && (
            <ChatStatsPopover
              messages={messages}
              isGroup={isGroup}
              onClose={() => setShowStats(false)}
              onJumpToDate={(ts) => { setShowStats(false); jumpToDate(ts) }}
            />
          )}
        </div>
        <button
          onClick={handleExportVisible}
          disabled={filteredMessages.length === 0}
          className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors text-gray-500 disabled:opacity-30 disabled:cursor-not-allowed"
          title={`Export visible messages (${filteredMessages.length})`}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
        </button>
        <button
          onClick={() => setShowMediaGallery(true)}
          disabled={!stats || stats.mediaCount === 0}
          className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors text-gray-500 disabled:opacity-30 disabled:cursor-not-allowed"
          title={stats && stats.mediaCount > 0 ? `Media Gallery (${stats.mediaCount} items)` : 'No media'}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <polyline points="21 15 16 10 5 21" />
          </svg>
        </button>
        <button
          onClick={() => { setSelectMode(!selectMode); setSelectedIds(new Set()) }}
          disabled={filteredMessages.length === 0}
          className={`p-1.5 rounded transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${
            selectMode ? 'bg-wechat-green/10 text-wechat-green' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700'
          }`}
          title={selectMode ? 'Exit select mode' : 'Select messages'}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 11l3 3L22 4" />
            <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
          </svg>
        </button>
        <button
          onClick={handleCopyAll}
          disabled={filteredMessages.length === 0}
          className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors text-gray-500 disabled:opacity-30 disabled:cursor-not-allowed"
          title="Copy all visible messages"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
        </button>
        <button
          onClick={handleCopyAllAsJson}
          disabled={filteredMessages.length === 0}
          className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors text-gray-500 disabled:opacity-30 disabled:cursor-not-allowed"
          title="Copy all visible as JSON"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
            <polyline points="10 9 9 9 8 9" />
          </svg>
        </button>
        <button
          onClick={toggleCompactMode}
          className={`p-1.5 rounded transition-colors ${compactMode ? 'bg-wechat-green/10 text-wechat-green' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700'}`}
          title={compactMode ? 'Comfortable density' : 'Compact density'}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="8" y1="6" x2="21" y2="6" />
            <line x1="8" y1="12" x2="21" y2="12" />
            <line x1="8" y1="18" x2="21" y2="18" />
            <line x1="3" y1="6" x2="3.01" y2="6" />
            <line x1="3" y1="12" x2="3.01" y2="12" />
            <line x1="3" y1="18" x2="3.01" y2="18" />
          </svg>
        </button>
        <button
          onClick={() => {
            const next = !autoScrollNewest
            setAutoScrollNewest(next)
            try { localStorage.setItem('wechat-viewer-autoscroll-newest', String(next)) } catch {}
          }}
          className={`p-1.5 rounded transition-colors ${autoScrollNewest ? 'bg-wechat-green/10 text-wechat-green' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700'}`}
          title={autoScrollNewest ? 'Auto-scroll: Newest (on)' : 'Auto-scroll: Remember position'}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="6 9 12 15 18 9" />
            {autoScrollNewest && <line x1="5" y1="5" x2="19" y2="19" stroke="currentColor" strokeWidth="2" opacity="0.3" />}
          </svg>
        </button>
        <button
          onClick={() => {
            const next = !showTypeBadges
            setShowTypeBadges(next)
            try { localStorage.setItem('wechat-viewer-show-type-badges', String(next)) } catch {}
          }}
          className={`p-1.5 rounded transition-colors ${showTypeBadges ? 'bg-wechat-green/10 text-wechat-green' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700'}`}
          title={showTypeBadges ? 'Hide type badges' : 'Show type badges'}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="2" y="2" width="20" height="20" rx="3" />
            <line x1="8" y1="7" x2="16" y2="7" />
            <line x1="8" y1="12" x2="16" y2="12" />
            <line x1="8" y1="17" x2="12" y2="17" />
          </svg>
        </button>
        <button
          onClick={() => {
            const next = !wordWrap
            setWordWrap(next)
            try { localStorage.setItem('wechat-viewer-word-wrap', String(next)) } catch {}
          }}
          className={`p-1.5 rounded transition-colors ${!wordWrap ? 'bg-wechat-green/10 text-wechat-green' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700'}`}
          title={wordWrap ? 'Word wrap: On' : 'Word wrap: Off'}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="4 6 20 6" />
            <polyline points="4 12 20 12" />
            <polyline points="4 18 14 18" />
            <line x1="18" y1="16" x2="18" y2="20" />
            <polyline points="16 18 18 16 20 18" />
          </svg>
        </button>
        <button
          onClick={() => {
            const next = !hideMedia
            setHideMedia(next)
            try { localStorage.setItem('wechat-viewer-hide-media', String(next)) } catch {}
          }}
          className={`p-1.5 rounded transition-colors ${hideMedia ? 'bg-wechat-green/10 text-wechat-green' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700'}`}
          title={hideMedia ? 'Show media previews' : 'Hide media previews'}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <polyline points="21 15 16 10 5 21" />
            {hideMedia && <line x1="2" y1="2" x2="22" y2="22" stroke="currentColor" strokeWidth="2" />}
          </svg>
        </button>
        <button
          onClick={() => setTimestampFormat(
            timestampFormat === 'off' ? 'absolute' : timestampFormat === 'absolute' ? 'relative' : 'off'
          )}
          className={`p-1.5 rounded transition-colors ${
            timestampFormat !== 'off' ? 'bg-wechat-green/10 text-wechat-green' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700'
          }`}
          title={timestampFormat === 'off' ? 'Show timestamps (absolute)' : timestampFormat === 'absolute' ? 'Show relative timestamps' : 'Hide timestamps'}
        >
          {timestampFormat === 'off' ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          ) : timestampFormat === 'absolute' ? (
            <span className="text-[11px] font-bold">12:30</span>
          ) : (
            <span className="text-[11px] font-bold">2h</span>
          )}
        </button>
        <button
          onClick={() => setShowShortcuts(true)}
          className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors text-gray-500"
          title="Keyboard shortcuts (?)"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
        </button>
        <button
          onClick={() => setShowExport(true)}
          className="px-3 py-1.5 text-xs bg-wechat-green text-white rounded hover:bg-emerald-600 transition-colors"
        >
          Export
        </button>
      </div>

      {/* Collapsed filter bar toggle */}
      {!isFullscreen && filterBarCollapsed && (
        <button
          onClick={() => setFilterBarCollapsed(false)}
          className="flex items-center gap-1.5 px-4 py-1 border-b border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 text-[10px] text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-750 transition-colors"
          title="Show filter bar"
        >
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="6 9 12 15 18 9" />
          </svg>
          Filters
          {(typeFilter.size > 0 || showBookmarked || senderFilter || timeFilter !== null || customRange !== null || hourRange !== null || sentReceivedFilter !== 'all' || showHiddenMessages || showLinksOnly || messageLengthFilter !== 'all' || subTypeFilter.size > 0) && (
            <span className="text-wechat-green font-medium">
              active ({[
                typeFilter.size > 0 ? 1 : 0,
                showBookmarked ? 1 : 0,
                senderFilter ? 1 : 0,
                timeFilter !== null ? 1 : 0,
                customRange !== null ? 1 : 0,
                hourRange !== null ? 1 : 0,
                sentReceivedFilter !== 'all' ? 1 : 0,
                showHiddenMessages ? 1 : 0,
                showLinksOnly ? 1 : 0,
                messageLengthFilter !== 'all' ? 1 : 0,
                subTypeFilter.size > 0 ? 1 : 0
              ].reduce((a, b) => a + b, 0)})
            </span>
          )}
        </button>
      )}

      {/* Message type filter */}
      {!isFullscreen && !filterBarCollapsed && (<>
      <div className="flex items-center gap-1 px-4 py-1.5 border-b border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-x-auto">
        {([
          { type: null, label: 'All' },
          { type: MessageType.TEXT, label: 'Text' },
          { type: MessageType.IMAGE, label: 'Image' },
          { type: MessageType.VIDEO, label: 'Video' },
          { type: MessageType.VOICE, label: 'Voice' },
          { type: MessageType.EMOJI, label: 'Sticker' },
          { type: MessageType.LOCATION, label: 'Location' },
          { type: MessageType.FILE_LINK_QUOTE, label: 'File/Link' },
          { type: MessageType.SYSTEM, label: 'System' }
        ] as const).map(({ type, label }) => {
          const count = type === null ? messages.length : (typeCounts[type] || 0)
          return (
            <button
              key={label}
              onClick={() => {
                if (type === null) { setTypeFilter(new Set()); return }
                const next = new Set(typeFilter)
                if (next.has(type)) next.delete(type)
                else next.add(type)
                setTypeFilter(next)
              }}
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0 transition-colors ${
                type === null
                  ? (typeFilter.size === 0 ? 'bg-wechat-green text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600')
                  : (typeFilter.has(type) ? 'bg-wechat-green text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600')
              }`}
            >
              {label}
              <span className={`ml-1 ${
                type === null ? (typeFilter.size === 0 ? 'text-white/70' : 'text-gray-400') : (typeFilter.has(type) ? 'text-white/70' : 'text-gray-400')
              }`}>
                {count}
              </span>
            </button>
          )
        })}
        {/* SubType filter chips */}
        {typeFilter.size > 0 && subTypeCounts.length > 0 && (
          <>
            <span className="text-[10px] text-gray-300 dark:text-gray-600 mx-0.5">|</span>
            {subTypeCounts.map(([subType, count]) => (
              <button
                key={subType}
                onClick={() => {
                  setSubTypeFilter((prev) => {
                    const next = new Set(prev)
                    if (next.has(subType)) next.delete(subType)
                    else next.add(subType)
                    return next
                  })
                }}
                className={`px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 transition-colors ${
                  subTypeFilter.has(subType)
                    ? 'bg-purple-500 text-white'
                    : 'bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 hover:bg-purple-100 dark:hover:bg-purple-900/30'
                }`}
              >
                st{subType} ({count})
              </button>
            ))}
          </>
        )}
        {/* Bookmark filter */}
        {bookmarkedIds.length > 0 && (
          <button
            onClick={() => { setShowBookmarked(!showBookmarked); setTypeFilter(new Set()) }}
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0 transition-colors ${
              showBookmarked
                ? 'bg-yellow-500 text-white'
                : 'bg-yellow-50 dark:bg-yellow-900/20 text-yellow-600 dark:text-yellow-400 hover:bg-yellow-100 dark:hover:bg-yellow-900/30'
            }`}
          >
            <span className="flex items-center gap-1">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" stroke="none">
                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
              </svg>
              Bookmarked
              <span className={showBookmarked ? 'text-white/70' : 'text-yellow-400'}>
                {messages.filter((m) => bookmarkedIds.includes(m.id)).length}
              </span>
            </span>
          </button>
        )}
        {/* Sender filter (group only) */}
        {isGroup && senders.length > 0 && (
          <select
            value={senderFilter || ''}
            onChange={(e) => setSenderFilter(e.target.value || null)}
            className="px-2 py-0.5 rounded-full text-[11px] bg-gray-100 dark:bg-gray-700 text-gray-500 border-none outline-none focus:ring-1 focus:ring-wechat-green cursor-pointer shrink-0"
          >
            <option value="">All Senders</option>
            {senders.map(([name, count]) => (
              <option key={name} value={name}>{name} ({count})</option>
            ))}
          </select>
        )}
        {/* Time range filters */}
        {[
          { label: 'Last 7d', cutoff: Math.floor(Date.now() / 1000) - 7 * 86400 },
          { label: 'Last 30d', cutoff: Math.floor(Date.now() / 1000) - 30 * 86400 }
        ].map(({ label, cutoff }) => (
          <button
            key={label}
            onClick={() => setTimeFilter(timeFilter === cutoff ? null : cutoff)}
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0 transition-colors ${
              timeFilter === cutoff
                ? 'bg-wechat-green text-white'
                : 'bg-gray-100 dark:bg-gray-700 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600'
            }`}
          >
            {label}
            {timeFilter === cutoff && (
              <span className="ml-1 text-white/70">
                {filteredMessages.length}
              </span>
            )}
          </button>
        ))}
        {/* Time of day filter */}
        {[
          { label: 'Morning', range: [6, 12] as [number, number] },
          { label: 'Afternoon', range: [12, 18] as [number, number] },
          { label: 'Evening', range: [18, 24] as [number, number] },
          { label: 'Night', range: [0, 6] as [number, number] }
        ].map(({ label, range }) => (
          <button
            key={label}
            onClick={() => setHourRange(
              hourRange && hourRange[0] === range[0] && hourRange[1] === range[1] ? null : range
            )}
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0 transition-colors ${
              hourRange && hourRange[0] === range[0] && hourRange[1] === range[1]
                ? 'bg-wechat-green text-white'
                : 'bg-gray-100 dark:bg-gray-700 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600'
            }`}
          >
            {label}
          </button>
        ))}
        {/* Sent/Received filter */}
        <button
          onClick={() => setSentReceivedFilter(sentReceivedFilter === 'all' ? 'sent' : sentReceivedFilter === 'sent' ? 'received' : 'all')}
          className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0 transition-colors ${
            sentReceivedFilter !== 'all'
              ? 'bg-wechat-green text-white'
              : 'bg-gray-100 dark:bg-gray-700 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600'
          }`}
          title="Cycle: All → Sent → Received"
        >
          {sentReceivedFilter === 'all' ? 'All Msgs' : sentReceivedFilter === 'sent' ? 'Sent' : 'Received'}
        </button>
        {/* Has Link filter */}
        <button
          onClick={() => setShowLinksOnly(!showLinksOnly)}
          className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0 transition-colors ${
            showLinksOnly
              ? 'bg-blue-500 text-white'
              : 'bg-gray-100 dark:bg-gray-700 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600'
          }`}
          title="Only messages containing links"
        >
          <span className="flex items-center gap-1">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </svg>
            Links
          </span>
        </button>
        {/* Message length filter */}
        <button
          onClick={() => setMessageLengthFilter(messageLengthFilter === 'all' ? 'short' : messageLengthFilter === 'short' ? 'medium' : messageLengthFilter === 'medium' ? 'long' : 'all')}
          className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0 transition-colors ${
            messageLengthFilter !== 'all'
              ? 'bg-wechat-green text-white'
              : 'bg-gray-100 dark:bg-gray-700 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600'
          }`}
          title="Cycle: All → Short (<50) → Medium (50-200) → Long (>200)"
        >
          {messageLengthFilter === 'all' ? 'Length' : messageLengthFilter === 'short' ? 'Short <50' : messageLengthFilter === 'medium' ? 'Med 50-200' : 'Long >200'}
        </button>
        {/* Hidden messages toggle */}
        {hiddenMessageIds.length > 0 && (
          <button
            onClick={() => setShowHiddenMessages(!showHiddenMessages)}
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0 transition-colors ${
              showHiddenMessages
                ? 'bg-gray-400 text-white'
                : 'bg-gray-100 dark:bg-gray-700 text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600'
            }`}
            title={showHiddenMessages ? 'Hide hidden messages' : 'Show hidden messages'}
          >
            <span className="flex items-center gap-1">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                <line x1="1" y1="1" x2="23" y2="23" />
              </svg>
              Hidden ({hiddenMessageIds.filter((id) => messages.some((m) => m.id === id)).length})
            </span>
          </button>
        )}
        {/* Custom range filter */}
        <div className="relative shrink-0">
          <button
            onClick={() => setShowCustomRange(!showCustomRange)}
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0 transition-colors ${
              customRange !== null
                ? 'bg-wechat-green text-white'
                : 'bg-gray-100 dark:bg-gray-700 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600'
            }`}
          >
            {customRange !== null
              ? `${formatDateShort(customRange[0])} ~ ${formatDateShort(customRange[1])}`
              : 'Custom...'}
          </button>
          {showCustomRange && (
            <div className="absolute left-0 top-full mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg p-2 z-20 flex items-center gap-1">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                placeholder="From"
                className="px-2 py-1 text-[10px] bg-gray-100 dark:bg-gray-700 rounded border-none outline-none focus:ring-1 focus:ring-wechat-green"
              />
              <span className="text-gray-400 text-[10px]">~</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                placeholder="To"
                className="px-2 py-1 text-[10px] bg-gray-100 dark:bg-gray-700 rounded border-none outline-none focus:ring-1 focus:ring-wechat-green"
              />
              <button
                onClick={() => {
                  if (customStart && customEnd) {
                    setCustomRange([Math.floor(new Date(customStart).getTime() / 1000), Math.floor(new Date(customEnd).getTime() / 1000) + 86400])
                    setTimeFilter(null)
                  } else {
                    setCustomRange(null)
                  }
                  setShowCustomRange(false)
                }}
                className="px-2 py-1 text-[10px] bg-wechat-green text-white rounded hover:bg-emerald-600 disabled:opacity-50 transition-colors"
                disabled={!customStart || !customEnd}
              >
                Apply
              </button>
              {customRange && (
                <button
                  onClick={() => { setCustomRange(null); setCustomStart(''); setCustomEnd(''); setShowCustomRange(false) }}
                  className="px-1.5 py-1 text-[10px] text-gray-400 hover:text-red-500 transition-colors"
                >
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
                </button>
              )}
            </div>
          )}
        </div>
        {(typeFilter.size > 0 || showBookmarked || senderFilter || timeFilter !== null || customRange !== null || hourRange !== null || sentReceivedFilter !== 'all' || showHiddenMessages || showLinksOnly || messageLengthFilter !== 'all' || subTypeFilter.size > 0) && (
          <>
            <span className="text-[10px] text-gray-400 ml-1">
              {filteredMessages.length} of {messages.length}
            </span>
            <button
              onClick={() => { setTypeFilter(new Set()); setShowBookmarked(false); setSenderFilter(null); setTimeFilter(null); setCustomRange(null); setCustomStart(''); setCustomEnd(''); setHourRange(null); setSentReceivedFilter('all'); setShowHiddenMessages(false); setShowLinksOnly(false); setMessageLengthFilter('all'); setSubTypeFilter(new Set()) }}
              className="text-[10px] text-gray-400 hover:text-red-500 ml-1 transition-colors"
              title="Clear all filters"
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
              </svg>
            </button>
          </>
        )}
        <div className="flex-1" />
        <button
          onClick={() => setFilterBarCollapsed(true)}
          className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors text-gray-400 hover:text-gray-600 shrink-0"
          title="Collapse filter bar"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="18 15 12 9 6 15" />
          </svg>
        </button>
      </div>

      {/* Active filter chips */}
      {(typeFilter.size > 0 || showBookmarked || senderFilter || timeFilter !== null || customRange !== null || hourRange !== null || sentReceivedFilter !== 'all' || showHiddenMessages || showLinksOnly || messageLengthFilter !== 'all' || subTypeFilter.size > 0) && (
        <div className="flex items-center gap-1.5 px-4 py-1.5 border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50 flex-wrap">
          <span className="text-[10px] text-gray-400 shrink-0">Filters:</span>
          {[...typeFilter].map((type) => (
            <button
              key={type}
              onClick={() => {
                const next = new Set(typeFilter)
                next.delete(type)
                setTypeFilter(next)
              }}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-wechat-green/10 text-wechat-green hover:bg-wechat-green/20 transition-colors"
            >
              {TYPE_FILTER_LABELS[type] || `Type ${type}`}
              <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
            </button>
          ))}
          {showBookmarked && (
            <button
              onClick={() => setShowBookmarked(false)}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-yellow-50 dark:bg-yellow-900/20 text-yellow-600 dark:text-yellow-400 hover:bg-yellow-100 dark:hover:bg-yellow-900/30 transition-colors"
            >
              <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" /></svg>
              Bookmarked
              <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
            </button>
          )}
          {senderFilter && (
            <button
              onClick={() => setSenderFilter(null)}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-colors"
            >
              <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
              {senderFilter}
              <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
            </button>
          )}
          {timeFilter !== null && (
            <button
              onClick={() => setTimeFilter(null)}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 hover:bg-purple-100 dark:hover:bg-purple-900/30 transition-colors"
            >
              <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
              Since {timeFilter === Math.floor(Date.now() / 1000) - 7 * 86400 ? '7 days ago' : '30 days ago'}
              <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
            </button>
          )}
          {customRange !== null && (
            <button
              onClick={() => { setCustomRange(null); setCustomStart(''); setCustomEnd('') }}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-pink-50 dark:bg-pink-900/20 text-pink-600 dark:text-pink-400 hover:bg-pink-100 dark:hover:bg-pink-900/30 transition-colors"
            >
              <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
              {formatDateShort(customRange[0])} ~ {formatDateShort(customRange[1])}
              <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
            </button>
          )}
          {hourRange !== null && (
            <button
              onClick={() => setHourRange(null)}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/30 transition-colors"
            >
              <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
              {hourRange[0] === 6 && hourRange[1] === 12 ? 'Morning' :
               hourRange[0] === 12 && hourRange[1] === 18 ? 'Afternoon' :
               hourRange[0] === 18 && hourRange[1] === 24 ? 'Evening' :
               hourRange[0] === 0 && hourRange[1] === 6 ? 'Night' : `${hourRange[0]}:00-${hourRange[1]}:00`}
              <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
            </button>
          )}
          {sentReceivedFilter !== 'all' && (
            <button
              onClick={() => setSentReceivedFilter('all')}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 hover:bg-green-100 dark:hover:bg-green-900/30 transition-colors"
            >
              <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                {sentReceivedFilter === 'sent'
                  ? <><polyline points="22 2 11 13" /><polyline points="22 2 15 22 11 13 2 9" /></>
                  : <><polyline points="22 17 12 7 2 17" /></>
                }
              </svg>
              {sentReceivedFilter === 'sent' ? 'Sent only' : 'Received only'}
              <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
            </button>
          )}
          {showHiddenMessages && (
            <button
              onClick={() => setShowHiddenMessages(false)}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
            >
              <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                <line x1="1" y1="1" x2="23" y2="23" />
              </svg>
              Showing hidden
              <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
            </button>
          )}
          {showLinksOnly && (
            <button
              onClick={() => setShowLinksOnly(false)}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-colors"
            >
              <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
              </svg>
              Has links
              <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
            </button>
          )}
          {messageLengthFilter !== 'all' && (
            <button
              onClick={() => setMessageLengthFilter('all')}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-teal-50 dark:bg-teal-900/20 text-teal-600 dark:text-teal-400 hover:bg-teal-100 dark:hover:bg-teal-900/30 transition-colors"
            >
              <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" />
                <line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" />
              </svg>
              {messageLengthFilter === 'short' ? 'Short (<50)' : messageLengthFilter === 'medium' ? 'Med (50-200)' : 'Long (>200)'}
              <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
            </button>
          )}
          {[...subTypeFilter].map((st) => (
            <button
              key={st}
              onClick={() => {
                const next = new Set(subTypeFilter)
                next.delete(st)
                setSubTypeFilter(next)
              }}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 hover:bg-purple-100 dark:hover:bg-purple-900/30 transition-colors"
            >
              <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
              SubType {st}
              <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
            </button>
          ))}
          <div className="flex-1" />
          <button
            onClick={() => { setTypeFilter(new Set()); setShowBookmarked(false); setSenderFilter(null); setTimeFilter(null); setCustomRange(null); setCustomStart(''); setCustomEnd(''); setHourRange(null); setSentReceivedFilter('all'); setShowHiddenMessages(false); setShowLinksOnly(false); setMessageLengthFilter('all'); setSubTypeFilter(new Set()) }}
            className="px-2 py-0.5 text-[10px] text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-full transition-colors font-medium shrink-0"
          >
            Clear all
          </button>
          <button
            onClick={() => { setExportMessageIds(filteredMessages.map((m) => m.id)); setShowExport(true) }}
            className="px-2.5 py-0.5 text-[10px] bg-wechat-green text-white rounded-full hover:bg-emerald-600 transition-colors font-medium shrink-0"
          >
            Export {filteredMessages.length} msg{filteredMessages.length !== 1 ? 's' : ''}
          </button>
        </div>
      )}

      {/* In-chat search bar */}
      {isSearchActive && (
        <div className="flex items-center gap-2 px-4 py-2 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-gray-400 shrink-0">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search in conversation..."
            className="flex-1 text-sm bg-transparent border-none outline-none"
          />
          <span className="text-xs text-gray-400 shrink-0">
            {searchMatchIndices.length > 0
              ? `${currentSearchPos + 1} of ${searchMatchIndices.length}`
              : 'No matches'}
          </span>
          <button
            onClick={goToPrevMatch}
            className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded shrink-0"
            title="Previous match"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="18 15 12 9 6 15" />
            </svg>
          </button>
          <button
            onClick={goToNextMatch}
            className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded shrink-0"
            title="Next match"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>
          <button
            onClick={() => setSearchCaseSensitive(!searchCaseSensitive)}
            className={`p-1 rounded shrink-0 text-[10px] font-bold transition-colors ${
              searchCaseSensitive
                ? 'bg-wechat-green/10 text-wechat-green'
                : 'text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
            }`}
            title={searchCaseSensitive ? 'Case sensitive (click for insensitive)' : 'Case insensitive (click for sensitive)'}
          >
            Aa
          </button>
          <button
            onClick={() => setSearchRegex(!searchRegex)}
            className={`p-1 rounded shrink-0 text-[10px] font-bold transition-colors ${
              searchRegex
                ? 'bg-wechat-green/10 text-wechat-green'
                : 'text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
            }`}
            title={searchRegex ? 'Regex search (click for plain text)' : 'Plain text search (click for regex)'}
          >
            .*
          </button>
          <button
            onClick={closeSearch}
            className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded shrink-0"
            title="Close search"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
              <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
            </svg>
          </button>
        </div>
      )}
      </>)}
      {/* Message display area */}
      <div className="flex-1 flex flex-col overflow-hidden" onContextMenu={handleEmptyAreaContextMenu}>
      <MessageList
        messages={filteredMessages}
        loading={loading}
        hasMore={typeFilter.size === 0 ? hasMore : false}
        total={typeFilter.size === 0 ? total : filteredMessages.length}
        onLoadMore={loadMore}
        highlightMessageId={highlightMessageId}
        searchQuery={searchQuery}
        searchMatchIndices={searchMatchIndices}
        currentSearchPos={currentSearchPos}
        emptyMessage={typeFilter.size > 0 || showBookmarked || senderFilter || timeFilter !== null || customRange !== null || hourRange !== null || sentReceivedFilter !== 'all' || showHiddenMessages || showLinksOnly || messageLengthFilter !== 'all' || subTypeFilter.size > 0 ? 'No messages match this filter' : undefined}
        onSenderClick={isGroup ? (name) => { setSenderFilter(senderFilter === name ? null : name) } : undefined}
        forceCompact={compactMode}
        onDateClick={(ts) => {
          const d = new Date(ts * 1000)
          setJumpDate(formatDateInput(d))
          setShowDatePicker(true)
        }}
        selectMode={selectMode}
        selectedIds={selectedIds}
        onToggleSelect={toggleSelect}
        restoreScrollIndex={restoreScrollIndex}
        onScrollIndexChange={handleScrollIndexChange}
        jumpToIndex={firstLastJumpVer > 0 ? firstLastJumpIndex : (randomJumpVer > 0 ? randomJumpIndex : (bookmarkJumpVer > 0 ? bookmarkNavPos : (lastReadJumpVer > 0 ? lastReadIndex : (jumpToUnreadTrigger > 0 ? session?.unreadCount ?? null : null))))}
        timestampFormat={timestampFormat}
        onDateFilter={handleDateFilter}
        unreadCount={session?.unreadCount}
        onFilterByType={(type) => setTypeFilter(new Set([type]))}
        onAddToNote={handleAddToNote}
        onFilterBySender={isGroup ? handleFilterBySender : undefined}
        onFilterByDate={handleDateFilter}
        onHideMessage={handleHideMessage}
        hiddenMessageIds={hiddenMessageIds}
        jumpToPercent={jumpPercentTrigger}
        showTypeBadges={showTypeBadges}
        wordWrap={wordWrap}
        hideMedia={hideMedia}
      />
      </div>

      {/* Batch selection bar */}
      {!isFullscreen && selectMode && (
        <div className="flex items-center gap-2 px-4 py-2 bg-wechat-green/10 dark:bg-wechat-green/20 border-t border-wechat-green/30 flex-wrap">
          <span className="text-xs font-medium text-wechat-green">
            {selectedIds.size > 0
              ? `${selectedIds.size} selected · ${selectedStats.chars.toLocaleString()} chars · ${selectedStats.words.toLocaleString()} words`
              : `Select messages (${filteredMessages.length} visible)`}
          </span>
          {selectedIds.size > 0 && Object.keys(selectedStats.typeCounts).length > 1 && (
            <span className="text-[10px] text-gray-400">
              {Object.entries(selectedStats.typeCounts)
                .sort((a, b) => b[1] - a[1])
                .map(([type, count]) => `${TYPE_FILTER_LABELS[parseInt(type)] || `t${type}`}:${count}`)
                .join(' · ')}
            </span>
          )}
          {/* Quick select by type */}
          {([
            { type: MessageType.TEXT, label: 'Text' },
            { type: MessageType.IMAGE, label: 'Img' },
            { type: MessageType.VIDEO, label: 'Vid' },
            { type: MessageType.EMOJI, label: 'Stk' }
          ] as const).map(({ type, label }) => {
            const count = filteredTypeCounts[type]
            if (!count) return null
            return (
              <button
                key={type}
                onClick={() => selectByType(type)}
                className="px-1.5 py-0.5 rounded text-[9px] bg-wechat-green/5 hover:bg-wechat-green/20 text-wechat-green transition-colors"
                title={`Select all ${label} (${count})`}
              >
                {label} ({count})
              </button>
            )
          })}
          <div className="flex-1" />
          <button
            onClick={handleSelectAll}
            className="px-2 py-0.5 text-[10px] text-wechat-green hover:text-emerald-700 font-medium transition-colors"
          >
            {allVisibleSelected ? 'Deselect All' : 'Select All'}
          </button>
          {selectedIds.size > 0 && (
            <>
              <button
                onClick={() => setSelectedIds(new Set())}
                className="px-2 py-0.5 text-[10px] text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
              >
                Clear
              </button>
              {selectedBookmarkState !== 'all' && (
                <button
                  onClick={handleBulkBookmark}
                  className="px-2 py-0.5 text-[10px] text-yellow-600 dark:text-yellow-400 hover:bg-yellow-50 dark:hover:bg-yellow-900/20 rounded transition-colors font-medium flex items-center gap-1"
                >
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                  </svg>
                  Bookmark
                </button>
              )}
              {selectedBookmarkState !== 'none' && (
                <button
                  onClick={handleBulkUnbookmark}
                  className="px-2 py-0.5 text-[10px] text-yellow-600 dark:text-yellow-400 hover:bg-yellow-50 dark:hover:bg-yellow-900/20 rounded transition-colors font-medium flex items-center gap-1"
                >
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" stroke="none">
                    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                  </svg>
                  Unbookmark
                </button>
              )}
              <button
                onClick={handleCopySelected}
                className="px-3 py-1 text-[11px] bg-wechat-green text-white rounded hover:bg-emerald-600 transition-colors font-medium"
              >
                Copy
              </button>
              <button
                onClick={handleCopySelectedAsMd}
                className="px-3 py-1 text-[11px] bg-white dark:bg-gray-700 text-wechat-green border border-wechat-green rounded hover:bg-wechat-green/5 transition-colors font-medium"
              >
                Copy MD
              </button>
              <button
                onClick={handleCopySelectedAsTable}
                className="px-3 py-1 text-[11px] bg-white dark:bg-gray-700 text-purple-600 border border-purple-500 rounded hover:bg-purple-50 dark:hover:bg-purple-900/20 transition-colors font-medium"
              >
                Copy TSV
              </button>
              <button
                onClick={() => setShowExport(true)}
                className="px-3 py-1 text-[11px] bg-white dark:bg-gray-700 text-wechat-green border border-wechat-green rounded hover:bg-wechat-green/5 transition-colors font-medium"
              >
                Export
              </button>
              <button
                onClick={handleExportSelected}
                className="px-3 py-1 text-[11px] bg-white dark:bg-gray-700 text-orange-600 border border-orange-500 rounded hover:bg-orange-50 dark:hover:bg-orange-900/20 transition-colors font-medium"
              >
                Export Sel
              </button>
            </>
          )}
        </div>
      )}

      {/* Media gallery */}
      {showMediaGallery && (
        <MediaGallery
          sessionId={sessionId}
          onClose={() => setShowMediaGallery(false)}
        />
      )}

      {/* Keyboard shortcuts */}
      {showShortcuts && (
        <ShortcutsDialog onClose={() => setShowShortcuts(false)} />
      )}

      {/* Export dialog */}
      {showExport && (
        <ExportDialog
          sessionId={sessionId}
          onClose={() => { setShowExport(false); setSelectMode(false); setSelectedIds(new Set()); setExportMessageIds(undefined) }}
          onExport={handleExport}
          messageIds={selectMode && selectedIds.size > 0 ? [...selectedIds] : exportMessageIds}
          initialTimeRange={customRange || timeFilter ? [customRange?.[0] ?? timeFilter!, customRange?.[1] ?? Math.floor(Date.now() / 1000)] : undefined}
          initialMessageTypes={typeFilter.size > 0 ? [...typeFilter] : undefined}
        />
      )}

      {/* Export progress */}
      {exporting && exportProgress && (
        <ExportProgress
          progress={exportProgress}
          onCancel={handleCancelExport}
        />
      )}

      {/* Toast notification */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50">
          <div className={`flex items-center gap-3 px-4 py-2 rounded-lg shadow-lg text-sm font-medium transition-all ${
            toast.type === 'success'
              ? 'bg-wechat-green text-white'
              : 'bg-red-500 text-white'
          }`}>
            <span>{toast.message}</span>
            {toast.filePath && (
              <button
                onClick={() => window.wechatAPI.showPathInFolder(toast.filePath!)}
                className="text-[11px] underline opacity-80 hover:opacity-100 transition-opacity whitespace-nowrap"
              >
                Show in folder
              </button>
            )}
          </div>
        </div>
      )}
      {/* Header context menu */}
      {headerContextMenu && (
        <ContextMenu
          x={headerContextMenu.x}
          y={headerContextMenu.y}
          items={headerContextItems}
          onClose={() => setHeaderContextMenu(null)}
        />
      )}
      {emptyAreaContextMenu && (
        <ContextMenu
          x={emptyAreaContextMenu.x}
          y={emptyAreaContextMenu.y}
          items={emptyAreaContextItems}
          onClose={() => setEmptyAreaContextMenu(null)}
        />
      )}
    </div>
  )
}
