import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import Lightbox from '../common/Lightbox'
import ContextMenu from '../common/ContextMenu'

interface MediaItem {
  id: string
  type: number
  timestamp: number
}

interface Props {
  sessionId: string
  onClose: () => void
}

const PAGE_SIZE = 30

export default function MediaGallery({ sessionId, onClose }: Props): JSX.Element {
  const [items, setItems] = useState<MediaItem[]>([])
  const [loading, setLoading] = useState(true)
  const [hasMore, setHasMore] = useState(false)
  const [total, setTotal] = useState(0)
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)
  const [lightboxType, setLightboxType] = useState<'image' | 'video'>('image')
  const [lightboxMessageId, setLightboxMessageId] = useState<string | null>(null)
  const [mediaFilter, setMediaFilter] = useState<number | null>(null)
  const [sortNewestFirst, setSortNewestFirst] = useState(true)
  const observerRef = useRef<HTMLDivElement | null>(null)
  const offsetRef = useRef(0)

  const loadPage = useCallback(async (offset: number) => {
    setLoading(true)
    try {
      const result = await window.wechatAPI.getMediaMessages({
        sessionId,
        offset,
        limit: PAGE_SIZE
      })
      const mapped: MediaItem[] = result.messages.map((m: any) => ({
        id: `local_${m.local_id ?? m.localId}`,
        type: m.Type ?? m.type ?? 3,
        timestamp: m.CreateTime ?? 0
      }))
      if (offset === 0) {
        setItems(mapped)
      } else {
        setItems((prev) => [...prev, ...mapped])
      }
      setTotal(result.total)
      setHasMore(result.hasMore)
      offsetRef.current = offset + mapped.length
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }, [sessionId])

  useEffect(() => {
    loadPage(0)
  }, [loadPage])

  useEffect(() => {
    const el = observerRef.current
    if (!el || !hasMore) return

    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loading) {
          loadPage(offsetRef.current)
        }
      },
      { threshold: 0.1 }
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [hasMore, loading, loadPage])

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxUrl) {
          setLightboxUrl(null); setLightboxMessageId(null)
        } else {
          onClose()
        }
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose, lightboxUrl])

  const typeCounts = useMemo(() => {
    let images = 0, videos = 0, stickers = 0, other = 0
    for (const item of items) {
      if (item.type === 3) images++
      else if (item.type === 43) videos++
      else if (item.type === 47) stickers++
      else other++
    }
    return { images, videos, stickers, other }
  }, [items])

  const filteredItems = useMemo(() => {
    let result = mediaFilter === null ? items : items.filter((item) => item.type === mediaFilter)
    return sortNewestFirst ? result : [...result].reverse()
  }, [items, mediaFilter, sortNewestFirst])

  // Group items by date for date headers
  const groupedItems = useMemo(() => {
    const result: ({ type: 'header'; label: string } | { type: 'item'; item: MediaItem })[] = []
    let lastDate = ''
    for (const item of filteredItems) {
      const d = item.timestamp ? new Date(item.timestamp * 1000).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' }) : ''
      if (d !== lastDate) {
        result.push({ type: 'header', label: d || 'Unknown date' })
        lastDate = d
      }
      result.push({ type: 'item', item })
    }
    return result
  }, [filteredItems])

  const formatDate = (ts: number) => {
    if (!ts) return ''
    return new Date(ts * 1000).toLocaleDateString([], { month: 'short', day: 'numeric' })
  }

  return (
    <div className="fixed inset-0 z-40 bg-white dark:bg-gray-900 flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shrink-0">
        <button
          onClick={onClose}
          className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
        <h3 className="font-medium text-sm flex-1">
          Media Gallery
          {total > 0 && (
            <span className="text-gray-400 font-normal ml-1">
              ({filteredItems.length}{mediaFilter !== null ? `/${total}` : ''})
            </span>
          )}
        </h3>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setSortNewestFirst(!sortNewestFirst)}
            className="px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 bg-gray-100 dark:bg-gray-700 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
            title={sortNewestFirst ? 'Newest first' : 'Oldest first'}
          >
            {sortNewestFirst ? '↓ Newest' : '↑ Oldest'}
          </button>
          {([
            { type: null, label: 'All' },
            { type: 3, label: 'Img', count: typeCounts.images },
            { type: 43, label: 'Vid', count: typeCounts.videos },
            { type: 47, label: 'Stk', count: typeCounts.stickers }
          ] as const).map(({ type, label, count }) => (
            <button
              key={label}
              onClick={() => setMediaFilter(mediaFilter === type ? null : type)}
              disabled={type !== null && count === 0}
              className={`px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${
                mediaFilter === type
                  ? 'bg-wechat-green text-white'
                  : 'bg-gray-100 dark:bg-gray-700 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600'
              }`}
            >
              {label}
              {type !== null && <span className={`ml-0.5 ${mediaFilter === type ? 'text-white/70' : 'text-gray-400'}`}>{count}</span>}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-y-auto p-4">
        {groupedItems.length === 0 && !loading && (
          <div className="flex items-center justify-center h-full text-gray-400 text-sm">
            {mediaFilter !== null ? 'No media match this filter' : 'No media found in this conversation'}
          </div>
        )}
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2">
          {groupedItems.map((entry) =>
            entry.type === 'header' ? (
              <div key={`h-${entry.label}`} className="col-span-full text-[10px] font-medium text-gray-400 uppercase tracking-wide pt-3 first:pt-0">
                {entry.label}
              </div>
            ) : (
              <MediaThumbnail
                key={entry.item.id}
                messageId={entry.item.id}
                type={entry.item.type}
                timestamp={entry.item.timestamp}
                onClick={(url) => { setLightboxUrl(url); setLightboxType(entry.item.type === 43 ? 'video' : 'image'); setLightboxMessageId(entry.item.id) }}
              />
            )
          )}
        </div>
        {/* Infinite scroll sentinel */}
        <div ref={observerRef} className="h-4" />
        {loading && (
          <div className="flex justify-center py-4">
            <div className="w-6 h-6 border-2 border-gray-300 border-t-wechat-green rounded-full animate-spin" />
          </div>
        )}
        {items.length > 0 && !hasMore && !loading && (
          <p className="text-center text-xs text-gray-400 py-4">
            {mediaFilter !== null
              ? `${filteredItems.length} of ${total} media items`
              : `All ${total} media items loaded`}
          </p>
        )}
      </div>

      {/* Lightbox */}
      {lightboxUrl && (
        <Lightbox
          imagePath={lightboxUrl}
          mediaType={lightboxType}
          messageId={lightboxMessageId ?? undefined}
          onClose={() => { setLightboxUrl(null); setLightboxMessageId(null) }}
        />
      )}
    </div>
  )
}

function MediaThumbnail({ messageId, type, timestamp, onClick }: {
  messageId: string
  type: number
  timestamp: number
  onClick: (url: string) => void
}): JSX.Element {
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(true)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(false)

    window.wechatAPI.getMediaPath(messageId).then((resolved) => {
      if (cancelled) return
      if (resolved) {
        setUrl(resolved)
      } else {
        setError(true)
      }
      setLoading(false)
    }).catch(() => {
      if (!cancelled) {
        setError(true)
        setLoading(false)
      }
    })

    return () => { cancelled = true }
  }, [messageId])

  const isVideo = type === 43
  const dateStr = timestamp ? new Date(timestamp * 1000).toLocaleDateString([], { month: 'short', day: 'numeric' }) : ''

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    setContextMenu({ x: e.clientX, y: e.clientY })
  }, [])

  const handleSave = useCallback(() => {
    if (!url) return
    const a = document.createElement('a')
    a.href = url
    a.download = url.split('/').pop()?.split('?')[0] || (isVideo ? 'video.mp4' : 'image.png')
    a.click()
  }, [url, isVideo])

  const handleShowInExplorer = useCallback(() => {
    window.wechatAPI.showItemInFolder(messageId).catch(() => {})
  }, [messageId])

  const contextItems = [
    { label: 'Save', onClick: handleSave },
    { label: 'Show in Explorer', onClick: handleShowInExplorer }
  ]

  return (
    <div
      className="aspect-square bg-gray-100 dark:bg-gray-800 rounded-lg overflow-hidden cursor-pointer relative group"
      onClick={() => url && onClick(url)}
      onContextMenu={handleContextMenu}
    >
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-5 h-5 border-2 border-gray-300 border-t-wechat-green rounded-full animate-spin" />
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center text-gray-400">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
            <line x1="9" y1="9" x2="15" y2="15" />
            <line x1="15" y1="9" x2="9" y2="15" />
          </svg>
        </div>
      )}
      {url && (
        <>
          <img
            src={url}
            alt=""
            className="w-full h-full object-cover"
            onError={() => setError(true)}
            loading="lazy"
          />
          {/* Type badge */}
          <div className="absolute top-1 left-1 bg-black/50 rounded px-1 py-0.5 text-white text-[9px]">
            {isVideo ? (
              <svg width="10" height="10" viewBox="0 0 24 24" fill="white">
                <polygon points="8 5 19 12 8 19 8 5" />
              </svg>
            ) : (
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
            )}
          </div>
          {/* Date overlay on hover */}
          {dateStr && (
            <div className="absolute bottom-0 left-0 right-0 bg-black/50 text-white text-[10px] text-center py-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
              {dateStr}
            </div>
          )}
          {isVideo && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-black/30 transition-colors">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="white" className="drop-shadow-lg">
                <polygon points="8 5 19 12 8 19 8 5" />
              </svg>
            </div>
          )}
        </>
      )}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={contextItems}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  )
}
