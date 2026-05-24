interface Props {
  onClose: () => void
}

const SHORTCUTS = [
  { keys: 'Ctrl+B', description: 'Toggle sidebar' },
  { keys: 'Ctrl+K', description: 'Focus sidebar search' },
  { keys: 'Ctrl+F', description: 'Search in current conversation' },
  { keys: 'Ctrl+D', description: 'Bookmark search-highlighted message' },
  { keys: 'Ctrl+E', description: 'Export current conversation' },
  { keys: 'Ctrl+G', description: 'Open media gallery' },
  { keys: 'Ctrl+W', description: 'Close session / go back' },
  { keys: 'Ctrl+Shift+A', description: 'Toggle message select mode' },
  { keys: 'Ctrl+A', description: 'Select all / deselect all (select mode)' },
  { keys: 'Ctrl+Home', description: 'Jump to newest message' },
  { keys: 'Ctrl+End', description: 'Jump to oldest loaded message' },
  { keys: 'F11', description: 'Toggle fullscreen chat mode' },
  { keys: 'Ctrl+= / Ctrl+-', description: 'Zoom text in/out' },
  { keys: 'Ctrl+0', description: 'Reset text zoom' },
  { keys: '?', description: 'Open shortcuts dialog' },
  { keys: 'Home', description: 'Jump to first contact' },
  { keys: 'End', description: 'Jump to last contact' },
  { keys: 'Enter', description: 'Open first match (search) / focused contact' },
  { keys: 'Shift+Enter', description: 'Search messages globally (sidebar search)' },
  { keys: 'Arrow Up/Down', description: 'Navigate contact list' },
  { keys: 'Esc', description: 'Close search / exit select mode / exit fullscreen' },
  { keys: 'Right-click message', description: 'Copy text / Bookmark / Show in Explorer' },
  { keys: 'Right-click session', description: 'Copy name / Pin / Rename / Export' },
  { keys: 'Double-click message', description: 'Copy message text' }
]

export default function ShortcutsDialog({ onClose }: Props): JSX.Element {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-80 p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-medium">Keyboard Shortcuts</h3>
          <button
            onClick={onClose}
            className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
            </svg>
          </button>
        </div>
        <div className="space-y-2">
          {SHORTCUTS.map((s, i) => (
            <div key={i} className="flex items-center justify-between text-sm">
              <span className="text-gray-600 dark:text-gray-400">{s.description}</span>
              <kbd className="px-2 py-0.5 text-xs bg-gray-100 dark:bg-gray-700 rounded font-mono text-gray-700 dark:text-gray-300">
                {s.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
