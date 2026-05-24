import { useState, useEffect } from 'react'
import type { ContactDetailDTO } from '../../../../shared/types/contact'

function formatRelative(timestamp: number): string {
  const now = Date.now()
  const diff = now - timestamp * 1000
  const seconds = Math.floor(diff / 1000)
  if (seconds < 60) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  const months = Math.floor(days / 30)
  if (months < 12) return `${months}mo ago`
  const years = Math.floor(days / 365)
  return `${years}y ago`
}

interface Props {
  userName: string
  isGroup: boolean
  talkerId?: number
  lastMessageTime?: number
  onClose: () => void
}

export default function ContactInfoPopover({ userName, isGroup, talkerId, lastMessageTime, onClose }: Props): JSX.Element {
  const [detail, setDetail] = useState<ContactDetailDTO | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    window.wechatAPI.getContactDetail({ userName, talkerId }).then((d) => {
      if (cancelled) return
      setDetail(d)
      setLoading(false)
    }).catch(() => {
      if (!cancelled) setLoading(false)
    })
    return () => { cancelled = true }
  }, [userName, talkerId])

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  return (
    <div
      className="absolute right-0 top-full mt-1 w-72 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl z-30"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Backdrop click to close */}
      <div className="fixed inset-0 z-[-1]" onClick={onClose} />

      {loading ? (
        <div className="p-6 flex justify-center">
          <div className="w-5 h-5 border-2 border-gray-300 border-t-wechat-green rounded-full animate-spin" />
        </div>
      ) : detail ? (
        <div className="p-4">
          {/* Header */}
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-md bg-wechat-green flex items-center justify-center text-white font-bold text-lg shrink-0">
              {isGroup ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              ) : (
                (detail.remark || detail.nickName || userName).charAt(0).toUpperCase()
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="font-medium text-sm truncate">{detail.remark || detail.nickName || userName}</h4>
              <p className="text-[10px] text-gray-400 truncate">
                {isGroup ? 'Group Chat' : 'Contact'}
                {lastMessageTime ? ` · Last active: ${formatRelative(lastMessageTime)}` : ''}
              </p>
            </div>
            <button
              onClick={onClose}
              className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded shrink-0"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
              </svg>
            </button>
          </div>

          {/* Fields */}
          <div className="space-y-2 text-sm">
            <InfoRow label="WeChat ID" value={detail.alias || userName} />
            {detail.nickName && detail.nickName !== userName && (
              <InfoRow label="Nickname" value={detail.nickName} />
            )}
            {detail.remark && (
              <InfoRow label="Remark" value={detail.remark} />
            )}
            {isGroup && detail.memberCount !== undefined && (
              <InfoRow label="Members" value={String(detail.memberCount)} />
            )}
            {isGroup && detail.ownMessageCount !== undefined && detail.ownMessageCount > 0 && (
              <InfoRow label="My Messages" value={String(detail.ownMessageCount)} />
            )}
            {isGroup && detail.ownerId && (
              <InfoRow label="Owner" value={detail.ownerId} />
            )}
            {isGroup && detail.notice && (
              <div>
                <span className="text-[10px] text-gray-400 uppercase tracking-wide">Notice</span>
                <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5 whitespace-pre-wrap break-words">{detail.notice}</p>
              </div>
            )}
            <InfoRow label="User Name" value={userName} mono />
          </div>
        </div>
      ) : (
        <div className="p-6 text-center text-sm text-gray-400">Contact info unavailable</div>
      )}
    </div>
  )
}

function InfoRow({ label, value, mono }: { label: string; value: string; mono?: boolean }): JSX.Element {
  return (
    <div>
      <span className="text-[10px] text-gray-400 uppercase tracking-wide">{label}</span>
      <p className={`text-xs text-gray-700 dark:text-gray-300 truncate ${mono ? 'font-mono select-all' : ''}`}>
        {value}
      </p>
    </div>
  )
}
