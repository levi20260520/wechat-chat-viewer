import { useEffect, useState, useCallback } from 'react'
import { useAppStore } from '../../stores/app-store'
import ShortcutsDialog from '../common/ShortcutsDialog'

interface Props {
  showShortcuts: boolean
  onToggleShortcuts: () => void
  onCloseShortcuts: () => void
}

export default function TitleBar({ showShortcuts, onToggleShortcuts, onCloseShortcuts }: Props): JSX.Element {
  const [isMaximized, setIsMaximized] = useState(false)
  const [isAlwaysOnTop, setIsAlwaysOnTop] = useState(false)
  const [isDark, setIsDark] = useState(() =>
    document.documentElement.classList.contains('dark')
  )
  const toggleSidebar = useAppStore((s) => s.toggleSidebar)

  useEffect(() => {
    const cleanup = window.wechatAPI?.onWindowStateChange?.((state) => {
      setIsMaximized(state === 'maximized')
    })
    return cleanup
  }, [])

  useEffect(() => {
    const cleanup = window.wechatAPI?.onAlwaysOnTopChanged?.((isOnTop) => {
      setIsAlwaysOnTop(isOnTop)
    })
    return cleanup
  }, [])

  const toggleTheme = useCallback(() => {
    const next = !isDark
    setIsDark(next)
    document.documentElement.classList.toggle('dark', next)
    localStorage.setItem('theme', next ? 'dark' : 'light')
  }, [isDark])

  const handleMinimize = (): void => window.wechatAPI?.minimizeWindow()
  const handleMaximize = (): void => window.wechatAPI?.maximizeWindow()
  const handleClose = (): void => window.wechatAPI?.closeWindow()

  return (
    <header className="titlebar-drag flex items-center justify-between h-8 bg-gray-100 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
      <div className="flex items-center gap-2 px-3">
        <button
          onClick={toggleSidebar}
          className="w-5 h-5 flex items-center justify-center hover:bg-gray-200 dark:hover:bg-gray-700 rounded transition-colors titlebar-no-drag"
          title="Toggle sidebar"
        >
          <svg width="12" height="10" viewBox="0 0 12 10" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-gray-500">
            <line x1="0" y1="1" x2="12" y2="1" />
            <line x1="0" y1="5" x2="12" y2="5" />
            <line x1="0" y1="9" x2="12" y2="9" />
          </svg>
        </button>
        <span className="text-xs font-medium text-gray-600 dark:text-gray-400">
          WeChat Chat Viewer
        </span>
        <button
          onClick={onToggleShortcuts}
          className="w-5 h-5 flex items-center justify-center rounded-full bg-gray-300 dark:bg-gray-600 text-[10px] font-bold text-gray-500 dark:text-gray-400 hover:bg-gray-400 dark:hover:bg-gray-500 transition-colors titlebar-no-drag"
          title="Keyboard shortcuts"
        >
          ?
        </button>
      </div>
      <div className="flex titlebar-no-drag">
        <button
          onClick={() => window.wechatAPI?.toggleAlwaysOnTop()}
          className={`w-8 h-8 flex items-center justify-center hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors ${
            isAlwaysOnTop ? 'text-wechat-green' : 'text-gray-500'
          }`}
          title={isAlwaysOnTop ? 'Always on Top (on)' : 'Always on Top (off)'}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill={isAlwaysOnTop ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
            <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
          </svg>
        </button>
        <button
          onClick={toggleTheme}
          className="w-8 h-8 flex items-center justify-center hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-500"
          title={isDark ? 'Light mode' : 'Dark mode'}
        >
          {isDark ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 18a6 6 0 1 1 0-12 6 6 0 0 1 0 12zM11 1h2v3h-2zM11 20h2v3h-2zM3.515 4.929l1.414-1.414L7.05 5.636 5.636 7.05zM16.95 18.364l1.414-1.414 2.121 2.121-1.414 1.414zM19.07 5.636l2.122-2.121 1.414 1.414-2.122 2.121zM5.636 16.95l1.414 1.414-2.121 2.121-1.414-1.414zM1 11h3v2H1zM20 11h3v2h-3z" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          )}
        </button>
        <button
          onClick={handleMinimize}
          className="w-8 h-8 flex items-center justify-center hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-500"
          title="Minimize"
        >
          <svg width="10" height="1" viewBox="0 0 10 1">
            <rect width="10" height="1" fill="currentColor" />
          </svg>
        </button>
        <button
          onClick={handleMaximize}
          className="w-8 h-8 flex items-center justify-center hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-500"
          title="Maximize"
        >
          <svg width="10" height="10" viewBox="0 0 10 10">
            <rect width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1" />
          </svg>
        </button>
        <button
          onClick={handleClose}
          className="w-8 h-8 flex items-center justify-center hover:bg-red-500 hover:text-white text-gray-500"
          title="Close"
        >
          <svg width="10" height="10" viewBox="0 0 10 10">
            <line x1="0" y1="0" x2="10" y2="10" stroke="currentColor" strokeWidth="1" />
            <line x1="10" y1="0" x2="0" y2="10" stroke="currentColor" strokeWidth="1" />
          </svg>
        </button>
      </div>
      {showShortcuts && <ShortcutsDialog onClose={onCloseShortcuts} />}
    </header>
  )
}
