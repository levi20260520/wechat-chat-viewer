import { useState, useCallback, useEffect, useRef, useMemo } from 'react'
import TitleBar from './components/layout/TitleBar'
import Sidebar from './components/layout/Sidebar'
import ChatView from './components/chat/ChatView'
import SearchResults from './components/search/SearchResults'
import { useAppStore } from './stores/app-store'
import { useContactStore } from './stores/contact-store'
import { useSearch } from './hooks/useSearch'

const MIN_SIDEBAR = 220
const MAX_SIDEBAR = 500
const DEFAULT_SIDEBAR = 320

const FONT_SIZE_KEY = 'wechat-viewer-font-size'
const MIN_FONT = 11
const MAX_FONT = 18
const DEFAULT_FONT = 14

function loadFontSize(): number {
  try {
    const raw = localStorage.getItem(FONT_SIZE_KEY)
    return raw ? parseInt(raw, 10) : DEFAULT_FONT
  } catch {
    return DEFAULT_FONT
  }
}

function saveFontSize(size: number): void {
  try {
    localStorage.setItem(FONT_SIZE_KEY, String(size))
  } catch { /* ignore */ }
}

const SIDEBAR_WIDTH_KEY = 'wechat-viewer-sidebar-width'

function loadSidebarWidth(): number {
  try {
    const raw = localStorage.getItem(SIDEBAR_WIDTH_KEY)
    const val = raw ? parseInt(raw, 10) : DEFAULT_SIDEBAR
    return Math.min(MAX_SIDEBAR, Math.max(MIN_SIDEBAR, val))
  } catch {
    return DEFAULT_SIDEBAR
  }
}

function saveSidebarWidth(width: number): void {
  try {
    localStorage.setItem(SIDEBAR_WIDTH_KEY, String(width))
  } catch { /* ignore */ }
}

export default function App(): JSX.Element {
  const { selectedSessionId, decryptStatus, setSelectedSessionId, sidebarCollapsed, toggleSidebar, toast, showToast } = useAppStore()
  const lastSessionRestoredRef = useRef(false)
  const sessions = useContactStore((s) => s.sessions)
  const [searchQuery, setSearchQuery] = useState('')
  const [lastSearchQuery, setLastSearchQuery] = useState('')
  const [targetMessageId, setTargetMessageId] = useState<string | null>(null)
  const [sidebarWidth, setSidebarWidth] = useState(loadSidebarWidth)
  const [fontSize, setFontSize] = useState(loadFontSize)
  const [showShortcuts, setShowShortcuts] = useState(false)
  const resizingRef = useRef(false)
  const sidebarWidthRef = useRef(sidebarWidth)
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  // Keep ref in sync
  useEffect(() => {
    sidebarWidthRef.current = sidebarWidth
  }, [sidebarWidth])
  const { results, loading, search, clearResults } = useSearch()

  const totalUnread = useMemo(
    () => sessions.reduce((sum, s) => sum + (s.unreadCount || 0), 0),
    [sessions]
  )

  // Apply font size as CSS variable
  useEffect(() => {
    document.documentElement.style.setProperty('--msg-font-size', `${fontSize}px`)
    saveFontSize(fontSize)
  }, [fontSize])

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => showToast(''), 2000)
    return () => clearTimeout(timer)
  }, [toast, showToast])

  // Restore last selected session on app start
  useEffect(() => {
    if (lastSessionRestoredRef.current) return
    if (decryptStatus !== 'ready' || sessions.length === 0) return
    if (selectedSessionId) return
    const lastId = localStorage.getItem('wechat-viewer-last-session')
    if (lastId && sessions.some((s) => s.id === lastId)) {
      lastSessionRestoredRef.current = true
      setSelectedSessionId(lastId)
    }
  }, [decryptStatus, sessions, selectedSessionId, setSelectedSessionId])

  // Auto-clear sidebar search when selecting a session
  useEffect(() => {
    if (selectedSessionId) setSearchQuery('')
  }, [selectedSessionId])

  // Update window title with unread count
  useEffect(() => {
    const prefix = totalUnread > 0 ? `(${totalUnread}) ` : ''
    document.title = `${prefix}WeChat Chat Viewer`
  }, [totalUnread])

  // Sidebar resize handlers
  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    resizingRef.current = true
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
  }, [])

  useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      if (!resizingRef.current) return
      const next = Math.min(MAX_SIDEBAR, Math.max(MIN_SIDEBAR, e.clientX))
      setSidebarWidth(next)
    }
    const handleUp = () => {
      if (resizingRef.current) {
        resizingRef.current = false
        document.body.style.cursor = ''
        document.body.style.userSelect = ''
        saveSidebarWidth(sidebarWidthRef.current)
      }
    }
    window.addEventListener('mousemove', handleMove)
    window.addEventListener('mouseup', handleUp)
    return () => {
      window.removeEventListener('mousemove', handleMove)
      window.removeEventListener('mouseup', handleUp)
    }
  }, [])

  const handleSearchMessages = useCallback((query: string) => {
    setLastSearchQuery(query)
    search(query)
  }, [search])

  const handleSelectSearchResult = useCallback((sessionId: string, messageId: string) => {
    setSelectedSessionId(sessionId)
    setTargetMessageId(messageId)
    // Don't clear results — user can go back to them
  }, [setSelectedSessionId])

  const handleCloseSearch = useCallback(() => {
    clearResults()
    setLastSearchQuery('')
  }, [clearResults])

  const handleTargetMessageRendered = useCallback(() => {
    setTargetMessageId(null)
  }, [])

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (results.length > 0) {
          handleCloseSearch()
        } else if (selectedSessionId) {
          setSelectedSessionId(null)
        }
      }
      // Ctrl+= / Ctrl+- / Ctrl+0 for font size
      if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) {
        e.preventDefault()
        setFontSize((prev) => {
          const next = Math.min(MAX_FONT, prev + 1)
          showToast(`Font: ${Math.round(next / DEFAULT_FONT * 100)}%`)
          return next
        })
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '-') {
        e.preventDefault()
        setFontSize((prev) => {
          const next = Math.max(MIN_FONT, prev - 1)
          showToast(`Font: ${Math.round(next / DEFAULT_FONT * 100)}%`)
          return next
        })
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        e.preventDefault()
        setFontSize(DEFAULT_FONT)
        showToast(`Font: 100%`)
      }
      // ? to open shortcuts dialog
      if (e.key === '?' && !(e.ctrlKey || e.metaKey)) {
        const target = e.target as HTMLElement
        if (target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA') {
          setShowShortcuts(true)
        }
      }
      // Ctrl+K to focus sidebar search
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault()
        if (sidebarCollapsed) toggleSidebar()
        setTimeout(() => searchInputRef.current?.focus(), 50)
      }
      // Ctrl+B to toggle sidebar
      if ((e.ctrlKey || e.metaKey) && e.key === 'b') {
        e.preventDefault()
        toggleSidebar()
      }
      // Ctrl+Tab / Ctrl+Shift+Tab to cycle conversations
      if ((e.ctrlKey || e.metaKey) && e.key === 'Tab' && sessions.length > 0) {
        e.preventDefault()
        const currentIdx = selectedSessionId
          ? sessions.findIndex((s) => s.id === selectedSessionId)
          : -1
        if (e.shiftKey) {
          const prevIdx = currentIdx <= 0 ? sessions.length - 1 : currentIdx - 1
          setSelectedSessionId(sessions[prevIdx].id)
        } else {
          const nextIdx = currentIdx >= sessions.length - 1 ? 0 : currentIdx + 1
          setSelectedSessionId(sessions[nextIdx].id)
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [results.length, selectedSessionId, sessions, handleCloseSearch, setSelectedSessionId, toggleSidebar, sidebarCollapsed])

  const showSearchResults = results.length > 0

  return (
    <div className="flex flex-col h-screen bg-wechat-bg dark:bg-wechat-bg-dark text-gray-900 dark:text-gray-100">
      <TitleBar showShortcuts={showShortcuts} onToggleShortcuts={() => setShowShortcuts(!showShortcuts)} onCloseShortcuts={() => setShowShortcuts(false)} />
      <div className="flex flex-1 overflow-hidden">
        {!sidebarCollapsed && (
          <div className="flex shrink-0" style={{ width: sidebarWidth }}>
            <Sidebar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onSearchMessages={handleSearchMessages}
              searchInputRef={searchInputRef}
            />
            <div
              onMouseDown={handleResizeStart}
              className="w-1 cursor-col-resize hover:bg-wechat-green/50 active:bg-wechat-green transition-colors shrink-0"
            />
          </div>
        )}
        {sidebarCollapsed && (
          <button
            onClick={toggleSidebar}
            className="shrink-0 w-7 border-r border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 flex items-center justify-center hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors group"
            title="Show sidebar"
          >
            <svg width="10" height="14" viewBox="0 0 10 14" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-gray-400 group-hover:text-gray-600">
              <polyline points="8 1 2 7 8 13" />
            </svg>
          </button>
        )}
        <main className="flex-1 flex flex-col overflow-hidden">
          {showSearchResults ? (
            <SearchResults
              results={results}
              loading={loading}
              query={lastSearchQuery}
              onClose={handleCloseSearch}
              onSelectMessage={handleSelectSearchResult}
            />
          ) : decryptStatus === 'ready' && selectedSessionId ? (
            <ChatView
              sessionId={selectedSessionId}
              targetMessageId={targetMessageId}
              onTargetMessageRendered={handleTargetMessageRendered}
            />
          ) : (
            <div className="flex-1 flex items-center justify-center text-gray-400 dark:text-gray-500 text-sm select-none">
              {decryptStatus === 'connecting'
                ? 'Connecting to database...'
                : decryptStatus === 'error'
                  ? 'Database connection failed. Check your settings.'
                  : 'Select a conversation to start viewing messages.'}
            </div>
          )}
        </main>
      </div>
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] px-4 py-2 bg-gray-900 dark:bg-gray-700 text-white text-sm rounded-lg shadow-lg animate-pulse pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  )
}
