import { useEffect, useMemo, useRef, useCallback, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { useContactStore } from '../../stores/contact-store'
import { useAppStore } from '../../stores/app-store'
import ContactItem from './ContactItem'
import type { SessionDTO } from '../../../../shared/types/contact'

export type SortMode = 'time' | 'name' | 'unread'

interface Props {
  searchQuery: string
  sortMode?: SortMode
  showUnreadOnly?: boolean
  showGroupsOnly?: boolean
  hideMuted?: boolean
}

type TimeBucket = 'pinned' | 'today' | 'yesterday' | 'thisWeek' | 'thisMonth' | 'earlier'
type ListItem = { type: 'header'; bucket: TimeBucket; label: string } | { type: 'session'; session: SessionDTO }

function getTimeBucket(timestamp: number): TimeBucket {
  if (!timestamp) return 'earlier'
  const now = new Date()
  const date = new Date(timestamp * 1000)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterday = new Date(today.getTime() - 86400000)
  const weekAgo = new Date(today.getTime() - 7 * 86400000)
  const monthAgo = new Date(today.getFullYear(), today.getMonth() - 1, today.getDate())

  if (date >= today) return 'today'
  if (date >= yesterday) return 'yesterday'
  if (date >= weekAgo) return 'thisWeek'
  if (date >= monthAgo) return 'thisMonth'
  return 'earlier'
}

const BUCKET_LABELS: Record<TimeBucket, string> = {
  pinned: 'Pinned',
  today: 'Today',
  yesterday: 'Yesterday',
  thisWeek: 'This Week',
  thisMonth: 'This Month',
  earlier: 'Earlier'
}

const BUCKET_ORDER: TimeBucket[] = ['pinned', 'today', 'yesterday', 'thisWeek', 'thisMonth', 'earlier']

export default function ContactList({ searchQuery, sortMode = 'time', showUnreadOnly = false, showGroupsOnly = false, hideMuted = false }: Props): JSX.Element {
  const { sessions, loading, setSessions, setLoading, hiddenSessionIds, sessionNotes, batchMarkAsRead, batchHide, batchPin } = useContactStore()
  const { setSelectedSessionId, decryptStatus, compactMode } = useAppStore()
  const containerRef = useRef<HTMLDivElement>(null)
  const [focusIndex, setFocusIndex] = useState(-1)
  const [showHidden, setShowHidden] = useState(false)
  const [collapsedBuckets, setCollapsedBuckets] = useState<Set<TimeBucket>>(new Set())
  const [batchMode, setBatchMode] = useState(false)
  const [batchSelectedIds, setBatchSelectedIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (decryptStatus !== 'ready') return
    const load = async (): Promise<void> => {
      setLoading(true)
      try {
        const s = await window.wechatAPI.getSessions()
        setSessions(s)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [decryptStatus])

  const hiddenSet = useMemo(() => new Set(hiddenSessionIds), [hiddenSessionIds])

  const filtered = useMemo(() => {
    if (searchQuery) {
      // When searching, include hidden sessions too
      const q = searchQuery.toLowerCase()
      const base = sessions.filter(
        (s) =>
          s.displayName.toLowerCase().includes(q) ||
          s.lastMessagePreview.toLowerCase().includes(q) ||
          (sessionNotes[s.id] || '').toLowerCase().includes(q) ||
          s.contactId.toLowerCase().includes(q) ||
          (s.id || '').toLowerCase().includes(q)
      )
      base.sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1
        if (sortMode === 'name') return a.displayName.localeCompare(b.displayName)
        if (sortMode === 'unread') {
          if (a.unreadCount !== b.unreadCount) return b.unreadCount - a.unreadCount
        }
        return b.lastMessageTime - a.lastMessageTime
      })
      return base
    }

    // Normal: separate visible and hidden
    let visible = sessions.filter((s) => !hiddenSet.has(s.id))
    const hidden = sessions.filter((s) => hiddenSet.has(s.id))

    if (showUnreadOnly) {
      visible = visible.filter((s) => s.unreadCount > 0)
    }

    if (showGroupsOnly) {
      visible = visible.filter((s) => s.isGroup)
    }

    if (hideMuted) {
      visible = visible.filter((s) => !s.isMuted)
    }

    const sortFn = (a: SessionDTO, b: SessionDTO) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1
      if (sortMode === 'name') return a.displayName.localeCompare(b.displayName)
      if (sortMode === 'unread') {
        if (a.unreadCount !== b.unreadCount) return b.unreadCount - a.unreadCount
      }
      return b.lastMessageTime - a.lastMessageTime
    }

    visible.sort(sortFn)
    hidden.sort(sortFn)
    return [...visible, ...hidden]
  }, [sessions, searchQuery, sortMode, hiddenSet, showUnreadOnly, showGroupsOnly, hideMuted])

  const items = useMemo((): ListItem[] => {
    if (searchQuery) {
      // Flat list when searching
      return filtered.map((session) => ({ type: 'session', session }) as ListItem)
    }

    // Separate visible and hidden sessions
    const visible = filtered.filter((s) => !hiddenSet.has(s.id))
    const hidden = filtered.filter((s) => hiddenSet.has(s.id))

    // Group visible sessions by time bucket
    const groups = new Map<TimeBucket, SessionDTO[]>()
    for (const s of visible) {
      const bucket = s.isPinned ? 'pinned' : getTimeBucket(s.lastMessageTime)
      if (!groups.has(bucket)) groups.set(bucket, [])
      groups.get(bucket)!.push(s)
    }

    const result: ListItem[] = []
    for (const bucket of BUCKET_ORDER) {
      const bucketSessions = groups.get(bucket)
      if (bucketSessions && bucketSessions.length > 0) {
        const isCollapsed = collapsedBuckets.has(bucket)
        result.push({ type: 'header', bucket, label: `${BUCKET_LABELS[bucket]} (${bucketSessions.length})` })
        if (!isCollapsed) {
          for (const session of bucketSessions) {
            result.push({ type: 'session', session })
          }
        }
      }
    }

    // Hidden section (collapsible, shown at bottom)
    if (hidden.length > 0) {
      result.push({ type: 'header', bucket: 'earlier', label: `Hidden (${hidden.length})` })
      if (showHidden) {
        for (const session of hidden) {
          result.push({ type: 'session', session })
        }
      }
    }

    return result
  }, [filtered, searchQuery, hiddenSet, showHidden, collapsedBuckets])

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => containerRef.current,
    estimateSize: (index) => items[index]?.type === 'header' ? 28 : 56,
    overscan: 5
  })

  // Navigate to next/prev session item (skip headers)
  const sessionIndices = useMemo(() => {
    const indices: number[] = []
    for (let i = 0; i < items.length; i++) {
      if (items[i].type === 'session') indices.push(i)
    }
    return indices
  }, [items])

  const handleSelect = useCallback((id: string) => {
    setSelectedSessionId(id)
  }, [setSelectedSessionId])

  const handleToggleBatch = useCallback((sessionId: string) => {
    setBatchSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(sessionId)) next.delete(sessionId)
      else next.add(sessionId)
      return next
    })
  }, [])

  const handleBatchSelectAll = useCallback(() => {
    const visibleSessions = items.filter((i) => i.type === 'session').map((i) => (i as { type: 'session'; session: SessionDTO }).session)
    if (visibleSessions.length === 0) return
    if (batchSelectedIds.size === visibleSessions.length) {
      setBatchSelectedIds(new Set())
    } else {
      setBatchSelectedIds(new Set(visibleSessions.map((s) => s.id)))
    }
  }, [items, batchSelectedIds.size])

  const handleBatchMarkRead = useCallback(() => {
    if (batchSelectedIds.size === 0) return
    batchMarkAsRead([...batchSelectedIds])
    setBatchSelectedIds(new Set())
  }, [batchSelectedIds, batchMarkAsRead])

  const handleBatchHide = useCallback(() => {
    if (batchSelectedIds.size === 0) return
    batchHide([...batchSelectedIds])
    setBatchSelectedIds(new Set())
    setBatchMode(false)
  }, [batchSelectedIds, batchHide])

  const handleBatchPin = useCallback(() => {
    if (batchSelectedIds.size === 0) return
    batchPin([...batchSelectedIds], true)
    setBatchSelectedIds(new Set())
  }, [batchSelectedIds, batchPin])

  const handleBatchUnpin = useCallback(() => {
    if (batchSelectedIds.size === 0) return
    batchPin([...batchSelectedIds], false)
    setBatchSelectedIds(new Set())
  }, [batchSelectedIds, batchPin])

  // Keyboard navigation
  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const handleKey = (e: KeyboardEvent) => {
      if (sessionIndices.length === 0) return

      const currentPos = focusIndex >= 0 ? sessionIndices.indexOf(focusIndex) : -1

      if (e.key === 'ArrowDown') {
        e.preventDefault()
        const nextPos = currentPos < sessionIndices.length - 1 ? currentPos + 1 : 0
        setFocusIndex(sessionIndices[nextPos])
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        const prevPos = currentPos > 0 ? currentPos - 1 : sessionIndices.length - 1
        setFocusIndex(sessionIndices[prevPos])
      } else if (e.key === 'Home') {
        e.preventDefault()
        setFocusIndex(sessionIndices[0])
      } else if (e.key === 'End') {
        e.preventDefault()
        setFocusIndex(sessionIndices[sessionIndices.length - 1])
      } else if (e.key === 'Enter' && focusIndex >= 0) {
        e.preventDefault()
        const item = items[focusIndex]
        if (item && item.type === 'session') {
          handleSelect(item.session.id)
        }
      } else if (/^[a-zA-Z]$/.test(e.key) && e.target === el) {
        e.preventDefault()
        const letter = e.key.toLowerCase()
        // Find first session starting with this letter
        for (let i = 0; i < items.length; i++) {
          if (items[i].type === 'session') {
            const session = (items[i] as { type: 'session'; session: SessionDTO }).session
            if (session.displayName.toLowerCase().startsWith(letter)) {
              setFocusIndex(i)
              break
            }
          }
        }
      }
    }

    el.addEventListener('keydown', handleKey)
    return () => el.removeEventListener('keydown', handleKey)
  }, [sessionIndices, focusIndex, items, handleSelect])

  // Scroll focused item into view
  useEffect(() => {
    if (focusIndex >= 0 && focusIndex < items.length) {
      virtualizer.scrollToIndex(focusIndex, { align: 'auto', behavior: 'smooth' })
    }
  }, [focusIndex, items.length, virtualizer])

  // Clear focus when items change
  useEffect(() => {
    setFocusIndex(-1)
  }, [items.length])

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs text-gray-400">
        Loading...
      </div>
    )
  }

  const visibleCount = sessions.filter((s) => !hiddenSet.has(s.id)).length
  const hiddenCount = sessions.filter((s) => hiddenSet.has(s.id)).length
  const unreadCount = sessions.reduce((sum, s) => sum + s.unreadCount, 0)

  if (items.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-2 text-xs text-gray-400 p-4 text-center">
        <span>
          {searchQuery
            ? 'No matching contacts'
            : showUnreadOnly
              ? 'No unread messages'
              : showGroupsOnly
                ? 'No group chats'
                : hideMuted
                  ? 'No unmuted sessions'
                  : sessions.length === 0
                    ? 'No sessions loaded'
                    : 'No sessions found'}
        </span>
        {searchQuery && (
          <button
            onClick={() => { /* searchQuery is controlled by parent, handled via focusing search input */ }}
            className="px-3 py-1 text-[10px] text-wechat-green hover:bg-wechat-green/10 rounded transition-colors"
            title="Clear search query"
          >
            Clear search
          </button>
        )}
        {(showUnreadOnly || showGroupsOnly || hideMuted) && (
          <span className="text-[10px] text-gray-500">Try clearing active filters</span>
        )}
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div ref={containerRef} className="flex-1 overflow-y-auto" tabIndex={0}>
        <div
          style={{
            height: `${virtualizer.getTotalSize()}px`,
            width: '100%',
            position: 'relative'
          }}
        >
          {virtualizer.getVirtualItems().map((virtualItem) => {
            const item = items[virtualItem.index]
            if (!item) return null

            return (
              <div
                key={virtualItem.key}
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
                {item.type === 'header' ? (
                  item.label.startsWith('Hidden') ? (
                    <button
                      onClick={() => setShowHidden(!showHidden)}
                      className="w-full px-3 py-1.5 text-[10px] text-gray-400 bg-gray-50 dark:bg-gray-800/50 font-medium hover:bg-gray-100 dark:hover:bg-gray-700/50 transition-colors flex items-center gap-1"
                    >
                      <svg
                        width="8" height="8" viewBox="0 0 8 8"
                        className={`transition-transform ${showHidden ? 'rotate-90' : ''}`}
                        fill="currentColor"
                      >
                        <path d="M2 0 L6 4 L2 8 Z" />
                      </svg>
                      {item.label}
                    </button>
                  ) : (
                    <button
                      onClick={() => setCollapsedBuckets((prev) => {
                        const next = new Set(prev)
                        if (next.has(item.bucket)) next.delete(item.bucket)
                        else next.add(item.bucket)
                        return next
                      })}
                      className="w-full px-3 py-1.5 text-[10px] text-gray-400 bg-gray-50 dark:bg-gray-800/50 font-medium hover:bg-gray-100 dark:hover:bg-gray-700/50 transition-colors flex items-center gap-1"
                    >
                      <svg
                        width="8" height="8" viewBox="0 0 8 8"
                        className={`transition-transform ${!collapsedBuckets.has(item.bucket) ? 'rotate-90' : ''}`}
                        fill="currentColor"
                      >
                        <path d="M2 0 L6 4 L2 8 Z" />
                      </svg>
                      {item.label}
                    </button>
                  )
                ) : (
                  <ContactItem
                    session={item.session}
                    onClick={() => handleSelect(item.session.id)}
                    isFocused={focusIndex === virtualItem.index}
                    compact={compactMode}
                    batchMode={batchMode}
                    isBatchSelected={batchSelectedIds.has(item.session.id)}
                    onToggleBatch={handleToggleBatch}
                  />
                )}
              </div>
            )
          })}
        </div>
      </div>
      {/* Batch actions bar */}
      {batchMode && (
        <div className="shrink-0 px-3 py-1.5 border-t border-gray-200 dark:border-gray-600 bg-wechat-green/5 dark:bg-wechat-green/10 flex items-center justify-between text-[10px]">
          <div className="flex items-center gap-1.5">
            <button
              onClick={handleBatchSelectAll}
              className="px-1.5 py-0.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-500 transition-colors"
            >
              {batchSelectedIds.size > 0 ? `Selected ${batchSelectedIds.size}` : 'Select All'}
            </button>
            {batchSelectedIds.size > 0 && (
              <>
                <button
                  onClick={handleBatchMarkRead}
                  className="px-1.5 py-0.5 rounded hover:bg-blue-100 dark:hover:bg-blue-900/30 text-blue-500 transition-colors"
                  title="Mark selected as read"
                >
                  Mark Read
                </button>
                <button
                  onClick={handleBatchPin}
                  className="px-1.5 py-0.5 rounded hover:bg-yellow-100 dark:hover:bg-yellow-900/30 text-yellow-600 transition-colors"
                  title="Pin selected"
                >
                  Pin
                </button>
                <button
                  onClick={handleBatchUnpin}
                  className="px-1.5 py-0.5 rounded hover:bg-yellow-100 dark:hover:bg-yellow-900/30 text-yellow-600 transition-colors"
                  title="Unpin selected"
                >
                  Unpin
                </button>
                <button
                  onClick={handleBatchHide}
                  className="px-1.5 py-0.5 rounded hover:bg-red-100 dark:hover:bg-red-900/30 text-red-500 transition-colors"
                  title="Hide selected"
                >
                  Hide
                </button>
              </>
            )}
          </div>
          <button
            onClick={() => { setBatchMode(false); setBatchSelectedIds(new Set()) }}
            className="px-1.5 py-0.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-400 transition-colors"
          >
            Done
          </button>
        </div>
      )}
      {/* Session count footer */}
      <div className="shrink-0 px-3 py-1 border-t border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 flex items-center justify-between text-[10px] text-gray-400">
        <span>
          {visibleCount} session{visibleCount !== 1 ? 's' : ''}
          {hiddenCount > 0 && ` · ${hiddenCount} hidden`}
        </span>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setBatchMode(!batchMode)}
            className={`hover:text-gray-600 dark:hover:text-gray-300 transition-colors ${batchMode ? 'text-wechat-green font-medium' : ''}`}
            title="Select sessions"
          >
            {batchMode ? 'Selecting...' : 'Select'}
          </button>
          {collapsedBuckets.size > 0 && (
            <button
              onClick={() => setCollapsedBuckets(new Set())}
              className="hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
              title="Expand all buckets"
            >
              Expand all
            </button>
          )}
          {collapsedBuckets.size < BUCKET_ORDER.length && (
            <button
              onClick={() => setCollapsedBuckets(new Set(BUCKET_ORDER))}
              className="hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
              title="Collapse all buckets"
            >
              Collapse all
            </button>
          )}
          {unreadCount > 0 && (
            <span className="text-red-400">{unreadCount} unread</span>
          )}
        </div>
      </div>
    </div>
  )
}
