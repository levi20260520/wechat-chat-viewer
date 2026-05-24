import { useState, useCallback } from 'react'
import { useAppStore } from '../../stores/app-store'
import { useContactStore } from '../../stores/contact-store'

export default function DbConnector(): JSX.Element {
  const [dataDir, setDataDir] = useState('')
  const [key, setKey] = useState('')
  const [connecting, setConnecting] = useState(false)
  const { decryptStatus, setDecryptStatus, setErrorMessage } = useAppStore()
  const setSessions = useContactStore((s) => s.setSessions)
  const setLoading = useContactStore((s) => s.setLoading)

  const handleConnect = useCallback(async () => {
    if (!dataDir.trim() || !key.trim()) return
    setConnecting(true)
    setDecryptStatus('extracting')
    setErrorMessage(null)
    try {
      const result = await window.wechatAPI.decryptManual({ dataDir: dataDir.trim(), key: key.trim() })
      if (result.decrypted.length > 0) {
        setDecryptStatus('ready')
        setLoading(true)
        try {
          const sessions = await window.wechatAPI.getSessions()
          setSessions(sessions)
        } finally {
          setLoading(false)
        }
      } else {
        setDecryptStatus('error')
        setErrorMessage(`Decryption failed. ${result.failed.length > 0 ? 'Failed: ' + result.failed.join(', ') : 'No databases found.'}`)
      }
    } catch (e) {
      setDecryptStatus('error')
      setErrorMessage(`Failed to decrypt: ${String(e)}`)
    } finally {
      setConnecting(false)
    }
  }, [dataDir, key, setDecryptStatus, setErrorMessage, setSessions, setLoading])

  return (
    <div className="p-3 border-b border-gray-200 dark:border-gray-700">
      <div className="flex items-center gap-1.5 mb-2">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-gray-400 shrink-0">
          <ellipse cx="12" cy="5" rx="9" ry="3" />
          <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
          <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
        </svg>
        <span className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">Database</span>
      </div>
      <input
        type="text"
        placeholder="Data directory (e.g. WeChat Files/wxid_.../Msg)"
        value={dataDir}
        onChange={(e) => setDataDir(e.target.value)}
        className="w-full text-xs px-2 py-1.5 rounded border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-gray-100 mb-1.5 focus:outline-none focus:border-wechat-green"
      />
      <input
        type="password"
        placeholder="Database key (hex)"
        value={key}
        onChange={(e) => setKey(e.target.value)}
        className="w-full text-xs px-2 py-1.5 rounded border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-gray-100 mb-2 focus:outline-none focus:border-wechat-green"
      />
      <button
        onClick={handleConnect}
        disabled={connecting || decryptStatus === 'extracting' || !dataDir.trim() || !key.trim()}
        className="w-full text-xs py-1.5 rounded bg-wechat-green hover:bg-emerald-600 text-white font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        {connecting ? 'Connecting...' : 'Connect'}
      </button>
    </div>
  )
}
