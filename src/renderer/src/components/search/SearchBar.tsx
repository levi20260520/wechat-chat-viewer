import { useState, useCallback, useEffect, useRef } from 'react'

const HISTORY_KEY = 'wechat-viewer-search-history'
const MAX_HISTORY = 10

function loadHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveHistory(history: string[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history))
  } catch { /* ignore */ }
}

interface Props {
  value: string
  onChange: (value: string) => void
  onSearchMessages?: (query: string) => void
  onSubmit?: () => void
  inputRef?: React.RefObject<HTMLInputElement | null>
}

export default function SearchBar({ value, onChange, onSearchMessages, onSubmit, inputRef }: Props): JSX.Element {
  const [history, setHistory] = useState<string[]>(loadHistory)
  const [showHistory, setShowHistory] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!showHistory) return
    const handleClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowHistory(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [showHistory])

  const addToHistory = useCallback((query: string) => {
    const q = query.trim()
    if (!q) return
    setHistory((prev) => {
      const next = [q, ...prev.filter((h) => h !== q)].slice(0, MAX_HISTORY)
      saveHistory(next)
      return next
    })
  }, [])

  const handleKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'Enter' && value.trim()) {
      if (e.shiftKey && onSearchMessages) {
        addToHistory(value.trim())
        onSearchMessages(value.trim())
      } else if (onSubmit) {
        onSubmit()
      }
    }
    if (e.key === 'Escape') {
      setShowHistory(false)
    }
  }

  const handleSelectHistory = (q: string) => {
    onChange(q)
    setShowHistory(false)
    if (onSearchMessages) {
      onSearchMessages(q)
    }
  }

  const handleClearHistory = (e: React.MouseEvent) => {
    e.stopPropagation()
    setHistory([])
    saveHistory([])
    setShowHistory(false)
  }

  return (
    <div className="relative" ref={containerRef}>
      <div className="relative">
        <svg
          className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => history.length > 0 && setShowHistory(true)}
          onKeyDown={handleKeyDown}
          placeholder="Search contacts... (Enter to open, Shift+Enter to search)"
          className="w-full pl-8 pr-3 py-1.5 text-sm bg-gray-100 dark:bg-gray-700 rounded-md
            border-none outline-none focus:ring-1 focus:ring-wechat-green
            placeholder-gray-400 dark:placeholder-gray-500"
        />
        {value && (
          <button
            onClick={() => onChange('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 hover:text-gray-600"
          >
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
            </svg>
          </button>
        )}
      </div>
      {showHistory && history.length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg z-40 py-1">
          <div className="flex items-center justify-between px-3 py-1">
            <span className="text-[10px] text-gray-400 uppercase tracking-wider">Recent searches</span>
            <button
              onClick={handleClearHistory}
              className="text-[10px] text-gray-400 hover:text-red-500 transition-colors"
            >
              Clear
            </button>
          </div>
          {history.map((q, i) => (
            <button
              key={i}
              onClick={() => handleSelectHistory(q)}
              className="w-full text-left px-3 py-1.5 text-xs text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors flex items-center gap-2"
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-gray-300 shrink-0">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <span className="truncate">{q}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
