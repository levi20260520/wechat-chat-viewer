import { useRef, useCallback, useEffect, useState, useMemo } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { MessageDTO } from '../../../../shared/types/message'
import MessageBubble from './MessageBubble'
import ContextMenu from '../common/ContextMenu'

interface Props {
  messages: MessageDTO[]
  loading: boolean
  hasMore: boolean
  total: number
  onLoadMore: () => void
  highlightMessageId?: string | null
  searchQuery?: string
  searchMatchIndices?: number[]
  currentSearchPos?: number
  emptyMessage?: string
  onSenderClick?: (senderName: string) => void
  forceCompact?: boolean
  onDateClick?: (timestamp: number) => void
  selectMode?: boolean
  selectedIds?: Set<string>
  onToggleSelect?: (messageId: string, index?: number, shiftKey?: boolean) => void
  restoreScrollIndex?: number | null
  onScrollIndexChange?: (index: number) => void
  jumpToIndex?: number | null
  timestampFormat?: 'off' | 'absolute' | 'relative'
  onDateFilter?: (timestamp: number) => void
  unreadCount?: number
  onFilterByType?: (type: number) => void
  onAddToNote?: (text: string) => void
  onFilterBySender?: (senderName: string) => void
  onFilterByDate?: (timestamp: number) => void
  onHideMessage?: (messageId: string) => void
  hiddenMessageIds?: string[]
  jumpToPercent?: number | null
  showTypeBadges?: boolean
  wordWrap?: boolean
  hideMedia?: boolean
}

function formatDateLabel(timestamp: number): string {
  const date = new Date(timestamp * 1000)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterday = new Date(today.getTime() - 86400000)
  const msgDay = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const dayName = date.toLocaleDateString([], { weekday: 'short' })

  if (msgDay.getTime() === today.getTime()) return `Today · ${dayName}`
  if (msgDay.getTime() === yesterday.getTime()) return `Yesterday · ${dayName}`

  const dateStr = date.getFullYear() === now.getFullYear()
    ? date.toLocaleDateString([], { month: 'long', day: 'numeric' })
    : date.toLocaleDateString([], { year: 'numeric', month: 'long', day: 'numeric' })
  return `${dateStr} · ${dayName}`
}

function needsDateSeparator(messages: MessageDTO[], index: number): boolean {
  if (index === 0) return true
  const curr = new Date(messages[index].timestamp * 1000)
  const prev = new Date(messages[index - 1].timestamp * 1000)
  return curr.toDateString() !== prev.toDateString()
}

function isConsecutive(messages: MessageDTO[], index: number): boolean {
  if (index === 0) return false
  const curr = messages[index]
  const prev = messages[index - 1]
  if (curr.isSent !== prev.isSent) return false
  if (curr.senderName !== prev.senderName) return false
  // Within 5 minutes
  return Math.abs(curr.timestamp - prev.timestamp) < 300
}

export default function MessageList({
  messages,
  loading,
  hasMore,
  total,
  onLoadMore,
  highlightMessageId,
  searchQuery,
  searchMatchIndices,
  currentSearchPos,
  emptyMessage,
  onSenderClick,
  forceCompact,
  onDateClick,
  selectMode,
  selectedIds,
  onToggleSelect,
  restoreScrollIndex,
  onScrollIndexChange,
  jumpToIndex,
  timestampFormat,
  onDateFilter,
  unreadCount,
  onFilterByType,
  onAddToNote,
  onFilterBySender,
  onFilterByDate,
  jumpToPercent,
  showTypeBadges,
  wordWrap,
  hideMedia
}: Props): JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)
  const scrolledRef = useRef(false)
  const [showScrollToBottom, setShowScrollToBottom] = useState(false)
  const [showScrollToTop, setShowScrollToTop] = useState(false)
  const [stickyDate, setStickyDate] = useState<{ label: string; count: number } | null>(null)
  const [showJumpBanner, setShowJumpBanner] = useState(false)
  const [viewingDate, setViewingDate] = useState<string | null>(null)
  const [scrollProgress, setScrollProgress] = useState(0)
  const [messagesBelow, setMessagesBelow] = useState(0)
  const [dateContextMenu, setDateContextMenu] = useState<{ x: number; y: number; timestamp: number } | null>(null)

  const virtualizer = useVirtualizer({
    count: messages.length,
    getScrollElement: () => containerRef.current,
    estimateSize: () => 72,
    overscan: 5
  })

  // Count messages per date for date separator labels
  const dateCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const msg of messages) {
      const d = new Date(msg.timestamp * 1000)
      const key = new Date(d.getFullYear(), d.getMonth(), d.getDate()).toDateString()
      counts.set(key, (counts.get(key) || 0) + 1)
    }
    return counts
  }, [messages])

  // Scroll to highlighted message (from search navigation)
  useEffect(() => {
    if (!highlightMessageId || scrolledRef.current) return
    const index = messages.findIndex((m) => m.id === highlightMessageId)
    if (index === -1) return
    scrolledRef.current = true
    virtualizer.scrollToIndex(index, { align: 'center', behavior: 'smooth' })
  }, [messages, highlightMessageId, virtualizer])

  // Scroll to current search match
  useEffect(() => {
    if (!searchMatchIndices || searchMatchIndices.length === 0) return
    if (currentSearchPos === undefined || currentSearchPos < 0) return
    const index = searchMatchIndices[currentSearchPos]
    if (index === undefined || index >= messages.length) return
    virtualizer.scrollToIndex(index, { align: 'center', behavior: 'smooth' })
  }, [searchMatchIndices, currentSearchPos, messages.length, virtualizer])

  // Restore scroll position when switching back to a session
  useEffect(() => {
    if (restoreScrollIndex == null || restoreScrollIndex < 0) return
    if (messages.length === 0) return
    const idx = Math.min(restoreScrollIndex, messages.length - 1)
    scrolledRef.current = true
    // Delay to let virtualizer settle
    const t = setTimeout(() => {
      virtualizer.scrollToIndex(idx, { align: 'start', behavior: 'auto' })
    }, 50)
    return () => clearTimeout(t)
  }, [restoreScrollIndex, messages.length, virtualizer])

  // Jump to a specific index (e.g., first unread)
  useEffect(() => {
    if (jumpToIndex == null || jumpToIndex < 0) return
    if (messages.length === 0) return
    const idx = Math.min(jumpToIndex, messages.length - 1)
    scrolledRef.current = true
    virtualizer.scrollToIndex(idx, { align: 'center', behavior: 'smooth' })
  }, [jumpToIndex, messages.length, virtualizer])

  // Jump to percentage
  useEffect(() => {
    if (jumpToPercent == null || jumpToPercent < 0 || jumpToPercent > 100) return
    const container = containerRef.current
    if (!container || messages.length === 0) return
    const maxScroll = container.scrollHeight - container.clientHeight
    const target = (jumpToPercent / 100) * maxScroll
    container.scrollTo({ top: target, behavior: 'smooth' })
  }, [jumpToPercent, messages.length])

  // Reset scroll state when messages are reset
  useEffect(() => {
    if (messages.length === 0) {
      scrolledRef.current = false
    }
  }, [messages.length])

  const handleScroll = useCallback(() => {
    const container = containerRef.current
    if (!container) return
    const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight
    if (distanceFromBottom < 100 && hasMore && !loading) {
      onLoadMore()
    }
    setShowScrollToBottom(container.scrollTop > 200)
    setShowScrollToTop(maxScroll > 0 && container.scrollTop < maxScroll - 200)
    setShowJumpBanner(container.scrollTop > 800)
    // Scroll progress (0 = bottom/newest, 1 = top/oldest)
    const maxScroll = container.scrollHeight - container.clientHeight
    setScrollProgress(maxScroll > 0 ? container.scrollTop / maxScroll : 0)

    // Track the date of the first visible message
    const firstVisible = virtualizer.getVirtualItems()[0]
    if (firstVisible && messages.length > 0) {
      const msg = messages[firstVisible.index]
      if (msg) {
        setViewingDate(formatDateLabel(msg.timestamp))
      }
      setMessagesBelow(firstVisible.index)
      onScrollIndexChange?.(firstVisible.index)
    }

    // Compute sticky date from the first visible item
    const items = virtualizer.getVirtualItems()
    if (items.length > 0 && messages.length > 0) {
      const firstIndex = items[0].index
      for (let i = firstIndex; i >= 0; i--) {
        if (needsDateSeparator(messages, i)) {
          const dateLabel = formatDateLabel(messages[i].timestamp)
          const d = new Date(messages[i].timestamp * 1000)
          const key = new Date(d.getFullYear(), d.getMonth(), d.getDate()).toDateString()
          const count = dateCounts.get(key) || 0
          // Only show sticky date if the date separator label has scrolled out of view
          setStickyDate(i === firstIndex ? null : { label: dateLabel, count })
          return
        }
      }
      setStickyDate(null)
    } else {
      setStickyDate(null)
    }
  }, [hasMore, loading, onLoadMore, messages, virtualizer])

  const scrollToBottom = useCallback(() => {
    if (messages.length > 0) {
      virtualizer.scrollToIndex(0, { align: 'start', behavior: 'smooth' })
    }
  }, [virtualizer, messages.length])

  const scrollToTop = useCallback(() => {
    if (messages.length > 0) {
      virtualizer.scrollToIndex(messages.length - 1, { align: 'end', behavior: 'smooth' })
    }
  }, [virtualizer, messages.length])

  // Ctrl+Home / Ctrl+End / PageUp / PageDown
  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const handleKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Home') {
        e.preventDefault()
        scrollToBottom()
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'End') {
        e.preventDefault()
        scrollToTop()
      } else if (e.key === 'PageDown') {
        e.preventDefault()
        el.scrollBy({ top: el.clientHeight * 0.8, behavior: 'smooth' })
      } else if (e.key === 'PageUp') {
        e.preventDefault()
        el.scrollBy({ top: -el.clientHeight * 0.8, behavior: 'smooth' })
      }
    }

    el.addEventListener('keydown', handleKey)
    return () => el.removeEventListener('keydown', handleKey)
  }, [scrollToBottom, scrollToTop])

  const isSearching = searchQuery && searchMatchIndices && searchMatchIndices.length > 0
  const currentMatchIndex = isSearching && currentSearchPos !== undefined
    ? searchMatchIndices[currentSearchPos]
    : null

  if (messages.length === 0) {
    if (loading) {
      return (
        <div className="flex-1 flex flex-col gap-3 p-4 animate-pulse">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className={`flex ${i % 2 === 0 ? 'justify-start' : 'justify-end'}`}
            >
              <div
                className={`h-8 rounded-lg bg-gray-200 dark:bg-gray-700 ${
                  i % 3 === 0 ? 'w-48' : i % 3 === 1 ? 'w-64' : 'w-36'
                }`}
              />
            </div>
          ))}
        </div>
      )
    }
    return (
      <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">
        {emptyMessage || 'No messages'}
      </div>
    )
  }

  return (
    <div className="flex-1 relative">
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="absolute inset-0 overflow-y-auto px-4 py-2"
      >
        {messages.length > 0 && (
          <div className="text-center py-2 text-[10px] text-gray-400 dark:text-gray-500">
            {loading
              ? `Loading... (${messages.length.toLocaleString()} of ${total.toLocaleString()})`
              : !hasMore
                ? `All ${total.toLocaleString()} messages loaded`
                : `${messages.length.toLocaleString()} of ${total.toLocaleString()} messages · scroll for more`
            }
          </div>
        )}
        <div
          style={{
            height: `${virtualizer.getTotalSize()}px`,
            width: '100%',
            position: 'relative'
          }}
        >
          {virtualizer.getVirtualItems().map((virtualItem) => {
            const msg = messages[virtualItem.index]
            if (!msg) return null
            const showSeparator = needsDateSeparator(messages, virtualItem.index)
            const compact = forceCompact || isConsecutive(messages, virtualItem.index)
            const isHighlighted = highlightMessageId === msg.id
            const isSearchMatch = currentMatchIndex === virtualItem.index

            return (
              <div
                key={msg.id}
                data-index={virtualItem.index}
                ref={virtualizer.measureElement}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  transform: `translateY(${virtualItem.start}px)`
                }}
              >
                {showSeparator && (() => {
                  const d = new Date(msg.timestamp * 1000)
                  const key = new Date(d.getFullYear(), d.getMonth(), d.getDate()).toDateString()
                  const count = dateCounts.get(key) || 0
                  return (
                    <div className="flex justify-center my-3">
                      <button
                        onClick={() => onDateClick?.(msg.timestamp)}
                        onContextMenu={(e) => {
                          if (!onDateFilter) return
                          e.preventDefault()
                          e.stopPropagation()
                          setDateContextMenu({ x: e.clientX, y: e.clientY, timestamp: msg.timestamp })
                        }}
                        onDoubleClick={() => onDateFilter?.(msg.timestamp)}
                        className={`text-[10px] text-gray-400 bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded-full ${
                          onDateClick ? 'hover:bg-gray-200 dark:hover:bg-gray-600 hover:text-gray-600 dark:hover:text-gray-300 cursor-pointer transition-colors' : ''
                        }`}
                        title={onDateFilter ? 'Click: jump to date · Double-click: filter to date · Right-click: menu' : (onDateClick ? 'Click to jump to this date' : undefined)}
                      >
                        {formatDateLabel(msg.timestamp)}
                        <span className="ml-1 text-gray-300 dark:text-gray-500">· {count} msg{count !== 1 ? 's' : ''}</span>
                      </button>
                    </div>
                  )
                })()}
                {unreadCount != null && unreadCount > 0 && virtualItem.index === unreadCount && (
                  <div className="flex items-center gap-2 my-2">
                    <div className="flex-1 h-px bg-red-300 dark:bg-red-700" />
                    <span className="text-[9px] font-medium text-red-500 dark:text-red-400 bg-red-50 dark:bg-red-900/20 px-2 py-0.5 rounded-full shrink-0">
                      New messages
                    </span>
                    <div className="flex-1 h-px bg-red-300 dark:bg-red-700" />
                  </div>
                )}
                <div className={isHighlighted ? 'ring-2 ring-wechat-green/50 rounded-lg' : ''}>
                  <MessageBubble
                    message={msg}
                    highlight={searchQuery}
                    isCurrentMatch={isSearchMatch}
                    compact={compact}
                    onSenderClick={onSenderClick}
                    selectMode={selectMode}
                    isSelected={selectedIds?.has(msg.id)}
                    onToggleSelect={onToggleSelect}
                    showTimestamp={timestampFormat !== 'off'}
                    timestampFormat={timestampFormat}
                    msgIndex={virtualItem.index}
                    msgTotal={messages.length}
                    onFilterByType={onFilterByType}
                    onAddToNote={onAddToNote}
                    onFilterBySender={onFilterBySender}
                    onFilterByDate={onFilterByDate}
                    onHideMessage={onHideMessage}
                    isHidden={hiddenMessageIds?.includes(msg.id)}
                    showTypeBadge={showTypeBadges}
                    wordWrap={wordWrap}
                    hideMedia={hideMedia}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Sticky date header */}
      {stickyDate && (
        <div className="absolute top-0 left-0 right-0 flex justify-center py-1.5 pointer-events-none z-10">
          <span className="text-[10px] text-gray-500 bg-white/90 dark:bg-gray-800/90 backdrop-blur-sm px-2.5 py-0.5 rounded-full shadow-sm border border-gray-200/50 dark:border-gray-700/50">
            {stickyDate.label}
            <span className="ml-1 text-gray-300 dark:text-gray-500">· {stickyDate.count} msg{stickyDate.count !== 1 ? 's' : ''}</span>
          </span>
        </div>
      )}

      {/* Jump to latest banner */}
      {showJumpBanner && (
        <button
          onClick={scrollToBottom}
          className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 bg-wechat-green text-white text-xs font-medium rounded-full shadow-lg hover:bg-emerald-600 transition-all"
        >
          <span className="flex items-center gap-1.5">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="6 9 12 15 18 9" />
            </svg>
            Jump to latest
            {viewingDate && <span className="text-white/70">· {viewingDate}</span>}
          </span>
        </button>
      )}

      {/* Scroll to top button (jump to oldest) */}
      {showScrollToTop && !showScrollToBottom && messages.length > 0 && (
        <button
          onClick={scrollToTop}
          className="absolute top-4 right-4 w-9 h-9 bg-white dark:bg-gray-700 border border-gray-200
            dark:border-gray-600 rounded-full shadow-lg flex items-center justify-center
            hover:bg-gray-50 dark:hover:bg-gray-600 transition-all z-10"
          title="Jump to oldest message"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="18 15 12 9 6 15" />
          </svg>
        </button>
      )}
      {/* Scroll to bottom button */}
      {showScrollToBottom && !showJumpBanner && (
        <button
          onClick={scrollToBottom}
          className="absolute bottom-4 right-4 bg-white dark:bg-gray-700 border border-gray-200
            dark:border-gray-600 rounded-full shadow-lg flex items-center gap-1
            hover:bg-gray-50 dark:hover:bg-gray-600 transition-all z-10 pl-2.5 pr-3 py-2"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="6 9 12 15 18 9" />
          </svg>
          {messagesBelow > 0 && (
            <span className="text-[10px] font-medium text-gray-500 dark:text-gray-400">
              {messagesBelow}
            </span>
          )}
        </button>
      )}
      {/* Reading progress bar */}
      {messages.length > 0 && scrollProgress > 0 && (
        <div
          className="absolute bottom-0 left-0 right-0 h-1 bg-gray-200 dark:bg-gray-700 z-10 group/progress hover:h-2 transition-all cursor-pointer"
          title={viewingDate ? `Viewing: ${viewingDate}` : 'Click to jump'}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect()
            const fraction = (e.clientX - rect.left) / rect.width
            const container = containerRef.current
            if (!container) return
            const maxScroll = container.scrollHeight - container.clientHeight
            container.scrollTo({ top: fraction * maxScroll, behavior: 'smooth' })
          }}
        >
          <div
            className="h-full bg-wechat-green/40 group-hover/progress:bg-wechat-green/60 transition-all duration-150"
            style={{ width: `${Math.round(scrollProgress * 100)}%` }}
          />
          {viewingDate && (
            <div className="absolute -top-5 left-1/2 -translate-x-1/2 text-[9px] text-gray-400 bg-white/90 dark:bg-gray-800/90 px-1.5 py-0.5 rounded opacity-0 group-hover/progress:opacity-100 transition-opacity pointer-events-none whitespace-nowrap shadow-sm">
              {viewingDate}
            </div>
          )}
        </div>
      )}
      {/* Date filter context menu */}
      {dateContextMenu && (
        <ContextMenu
          x={dateContextMenu.x}
          y={dateContextMenu.y}
          items={[
            {
              label: 'Filter to this date',
              onClick: () => onDateFilter?.(dateContextMenu.timestamp)
            }
          ]}
          onClose={() => setDateContextMenu(null)}
        />
      )}
    </div>
  )
}
