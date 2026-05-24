interface Props {
  onClose: () => void
}

interface ShortcutCategory {
  title: string
  keys: { key: string; description: string }[]
}

const SHORTCUTS: ShortcutCategory[] = [
  {
    title: 'General',
    keys: [
      { key: '?', description: 'Show keyboard shortcuts' },
      { key: 'Ctrl+F', description: 'Search in conversation' },
      { key: 'Ctrl+E', description: 'Export chat' },
      { key: 'Ctrl+G', description: 'Open media gallery' },
      { key: 'Ctrl+W', description: 'Close current chat' },
      { key: 'Ctrl+B', description: 'Toggle sidebar' },
      { key: 'F11', description: 'Toggle fullscreen' },
      { key: 'Escape', description: 'Exit fullscreen / select mode / search' },
      { key: 'Ctrl+=', description: 'Increase font size' },
      { key: 'Ctrl+-', description: 'Decrease font size' },
      { key: 'Ctrl+0', description: 'Reset font size' }
    ]
  },
  {
    title: 'Navigation',
    keys: [
      { key: 'Alt+Left', description: 'Go back to previous session' },
      { key: 'Alt+Right', description: 'Go forward to next session' },
      { key: 'Ctrl+Shift+R', description: 'Jump to random message' },
      { key: 'Ctrl+Home', description: 'Jump to latest messages' },
      { key: 'Ctrl+End', description: 'Jump to oldest messages' },
      { key: 'PageUp / PageDown', description: 'Scroll up / down' },
      { key: 'Ctrl+click bookmark nav', description: 'Jump to first / last bookmark' }
    ]
  },
  {
    title: 'Search',
    keys: [
      { key: 'Enter', description: 'Next match' },
      { key: 'Shift+Enter', description: 'Previous match' },
      { key: 'Ctrl+D', description: 'Bookmark current search match' },
      { key: 'Aa toggle', description: 'Toggle case sensitive' },
      { key: '.* toggle', description: 'Toggle regex search' },
      { key: 'Escape', description: 'Close search' }
    ]
  },
  {
    title: 'Selection',
    keys: [
      { key: 'Ctrl+Shift+A', description: 'Toggle select mode' },
      { key: 'Ctrl+A', description: 'Select / deselect all (in select mode)' },
      { key: 'Shift+click', description: 'Range select between messages' }
    ]
  },
  {
    title: 'Filtering',
    keys: [
      { key: 'Alt+1', description: 'Toggle text filter' },
      { key: 'Alt+2', description: 'Toggle image filter' },
      { key: 'Alt+3', description: 'Toggle video filter' },
      { key: 'Alt+4', description: 'Toggle voice filter' },
      { key: 'Alt+5', description: 'Toggle sticker filter' },
      { key: 'Alt+6', description: 'Cycle sent/received filter' },
      { key: 'Alt+0', description: 'Clear all type filters' },
      { key: 'Alt+M', description: 'Toggle media-only filter' },
      { key: 'Alt+H', description: 'Toggle hidden messages' },
      { key: 'Alt+L', description: 'Toggle has-link filter' },
      { key: 'Alt+K', description: 'Cycle message length filter' },
      { key: 'Ctrl+Shift+B', description: 'Toggle bookmark filter' },
      { key: 'Double-click date', description: 'Filter to date' }
    ]
  }
]

export default function ShortcutsDialog({ onClose }: Props): JSX.Element {
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center" onClick={onClose}>
      <div
        className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-[480px] max-h-[80vh] overflow-y-auto p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-medium text-lg">Keyboard Shortcuts</h3>
          <button
            onClick={onClose}
            className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
            </svg>
          </button>
        </div>

        <div className="space-y-4">
          {SHORTCUTS.map((category) => (
            <div key={category.title}>
              <h4 className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-2">
                {category.title}
              </h4>
              <div className="space-y-1">
                {category.keys.map(({ key, description }) => (
                  <div key={key} className="flex items-center justify-between text-sm">
                    <span className="text-gray-600 dark:text-gray-300">{description}</span>
                    <kbd className="px-2 py-0.5 text-[11px] bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 rounded font-mono">
                      {key}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
