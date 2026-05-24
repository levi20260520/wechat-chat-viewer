import { useCallback, useState, useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import DbConnector from '../key/DbConnector'
import ContactList from '../contacts/ContactList'
import type { SortMode } from '../contacts/ContactList'
import SearchBar from '../search/SearchBar'
import { useAppStore } from '../../stores/app-store'
import { useContactStore } from '../../stores/contact-store'

const SORT_KEY = 'wechat-viewer-sort-mode'

function loadSortMode(): SortMode {
  try {
    const raw = localStorage.getItem(SORT_KEY)
    if (raw === 'time' || raw === 'name' || raw === 'unread') return raw
  } catch { /* ignore */ }
  return 'time'
}

function saveSortMode(mode: SortMode): void {
  try { localStorage.setItem(SORT_KEY, mode) } catch { /* ignore */ }
}

interface Props {
  searchQuery: string
  onSearchChange: (query: string) => void
  onSearchMessages: (query: string) => void
  searchInputRef?: RefObject<HTMLInputElement | null>
}

function formatRelativeTime(ts: number): string {
  const seconds = Math.floor((Date.now() - ts) / 1000)
  if (seconds < 60) return 'just now'
  const mins = Math.floor(seconds / 60)
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

export default function Sidebar({ searchQuery, onSearchChange, onSearchMessages, searchInputRef }: Props): JSX.Element {
  const { decryptStatus, setSelectedSessionId } = useAppStore()
  const setSessions = useContactStore((s) => s.setSessions)
  const setLoading = useContactStore((s) => s.setLoading)
  const lastRefreshTime = useContactStore((s) => s.lastRefreshTime)
  const markAllAsRead = useContactStore((s) => s.markAllAsRead)
  const sessions = useContactStore((s) => s.sessions)
  const sessionNotes = useContactStore((s) => s.sessionNotes)
  const sessionNames = useContactStore((s) => s.sessionNames)
  const totalUnread = sessions.reduce((sum, s) => sum + s.unreadCount, 0)
  const [refreshing, setRefreshing] = useState(false)
  const [sortMode, setSortMode] = useState<SortMode>(loadSortMode)
  const [showSortMenu, setShowSortMenu] = useState(false)
  const [showUnreadOnly, setShowUnreadOnly] = useState(false)
  const [showGroupsOnly, setShowGroupsOnly] = useState(false)
  const [hideMuted, setHideMuted] = useState(false)
  const sortMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!showSortMenu) return
    const handleClick = (e: MouseEvent) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(e.target as Node)) {
        setShowSortMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [showSortMenu])

  const handleSearchSubmit = useCallback(() => {
    if (!searchQuery.trim()) return
    const q = searchQuery.toLowerCase()
    const match = sessions.find(
      (s) =>
        s.displayName.toLowerCase().includes(q) ||
        s.lastMessagePreview.toLowerCase().includes(q) ||
        (sessionNotes[s.id] || '').toLowerCase().includes(q)
    )
    if (match) setSelectedSessionId(match.id)
  }, [searchQuery, sessions, sessionNotes, setSelectedSessionId])

  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    setLoading(true)
    try {
      const s = await window.wechatAPI.getSessions()
      setSessions(s)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [setSessions, setLoading])

  const handleExportSessions = useCallback(() => {
    const lines = ['DisplayName,SessionID,UnreadCount,IsGroup,IsMuted,IsPinned,LastMessageTime']
    for (const s of sessions) {
      const name = sessionNames[s.id] || s.displayName
      const ts = s.lastMessageTime ? new Date(s.lastMessageTime * 1000).toISOString() : ''
      lines.push(`"${name.replace(/"/g, '""')}","${s.id}",${s.unreadCount},${s.isGroup},${s.isMuted},${s.isPinned},${ts}`)
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `wechat-sessions-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }, [sessions, sessionNames])

  return (
    <aside className="w-full flex flex-col border-r border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
      <DbConnector />
      {decryptStatus === 'ready' && (
        <>
          <div className="flex items-center gap-1 px-3 py-2">
            <div className="flex-1">
              <SearchBar
                value={searchQuery}
                onChange={onSearchChange}
                onSearchMessages={onSearchMessages}
                onSubmit={handleSearchSubmit}
                inputRef={searchInputRef}
              />
            </div>
            <div className="relative" ref={sortMenuRef}>
              <button
                onClick={() => setShowSortMenu(!showSortMenu)}
                className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors text-gray-400 hover:text-gray-600 shrink-0"
                title={`Sort: ${sortMode === 'time' ? 'By time' : sortMode === 'name' ? 'By name' : 'By unread'}`}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="6" y1="12" x2="18" y2="12" />
                  <line x1="10" y1="18" x2="14" y2="18" />
                </svg>
              </button>
              {showSortMenu && (
                <div className="absolute right-0 top-full mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg z-30 py-1 w-32">
                  {([
                    { mode: 'time' as const, label: 'By Time' },
                    { mode: 'name' as const, label: 'By Name' },
                    { mode: 'unread' as const, label: 'By Unread' }
                  ]).map(({ mode, label }) => (
                    <button
                      key={mode}
                      onClick={() => { setSortMode(mode); saveSortMode(mode); setShowSortMenu(false) }}
                      className={`w-full text-left px-3 py-1.5 text-xs hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors ${
                        sortMode === mode ? 'text-wechat-green font-medium' : 'text-gray-600 dark:text-gray-400'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              onClick={() => setShowUnreadOnly(!showUnreadOnly)}
              className={`p-1.5 rounded transition-colors shrink-0 ${
                showUnreadOnly
                  ? 'bg-red-100 dark:bg-red-900/30 text-red-500'
                  : 'text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 hover:text-gray-600'
              }`}
              title={showUnreadOnly ? 'Show all sessions' : 'Show unread only'}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="6" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            </button>
            <button
              onClick={() => setShowGroupsOnly(!showGroupsOnly)}
              className={`p-1.5 rounded transition-colors shrink-0 ${
                showGroupsOnly
                  ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-500'
                  : 'text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 hover:text-gray-600'
              }`}
              title={showGroupsOnly ? 'Show all sessions' : 'Show groups only'}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </button>
            <button
              onClick={() => setHideMuted(!hideMuted)}
              className={`p-1.5 rounded transition-colors shrink-0 ${
                hideMuted
                  ? 'bg-gray-200 dark:bg-gray-600 text-gray-600 dark:text-gray-300'
                  : 'text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 hover:text-gray-600'
              }`}
              title={hideMuted ? 'Show muted sessions' : 'Hide muted sessions'}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            </button>
            {totalUnread > 0 && (
              <button
                onClick={() => markAllAsRead()}
                className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors text-gray-400 hover:text-red-500 shrink-0"
                title={`Mark all as read (${totalUnread} unread)`}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 11l3 3L22 4" />
                  <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                </svg>
              </button>
            )}
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors text-gray-400 hover:text-gray-600 disabled:opacity-50 shrink-0"
              title="Refresh sessions"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className={refreshing ? 'animate-spin' : ''}
              >
                <polyline points="23 4 23 10 17 10" />
                <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
              </svg>
            </button>
            <button
              onClick={handleExportSessions}
              disabled={sessions.length === 0}
              className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors text-gray-400 hover:text-gray-600 disabled:opacity-50 shrink-0"
              title="Export session list as CSV"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
            </button>
          </div>
          {lastRefreshTime && (
            <div className="px-3 pb-1">
              <span className="text-[10px] text-gray-400 dark:text-gray-500">
                Updated {formatRelativeTime(lastRefreshTime)}
              </span>
            </div>
          )}
          <ContactList searchQuery={searchQuery} sortMode={sortMode} showUnreadOnly={showUnreadOnly} showGroupsOnly={showGroupsOnly} hideMuted={hideMuted} />
        </>
      )}
    </aside>
  )
}
