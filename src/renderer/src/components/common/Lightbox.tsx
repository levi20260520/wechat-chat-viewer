import { useEffect, useRef, useState, useCallback } from 'react'

interface Props {
  imagePath: string
  mediaType?: 'image' | 'video'
  messageId?: string
  onClose: () => void
}

export default function Lightbox({ imagePath, mediaType, messageId, onClose }: Props): JSX.Element {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const dragStart = useRef({ x: 0, y: 0 })
  const panStart = useRef({ x: 0, y: 0 })

  const handleSave = () => {
    const a = document.createElement('a')
    a.href = imagePath
    a.download = imagePath.split('/').pop()?.split('?')[0] || (mediaType === 'video' ? 'video.mp4' : 'image.png')
    a.click()
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  useEffect(() => {
    if (mediaType === 'video' && videoRef.current) {
      videoRef.current.play().catch(() => {})
    }
  }, [mediaType])

  const resetTransform = useCallback(() => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }, [])

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault()
    const delta = e.deltaY > 0 ? -0.25 : 0.25
    setZoom((prev) => Math.max(0.5, Math.min(8, prev + delta)))
  }, [])

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (zoom <= 1) return
    e.preventDefault()
    setDragging(true)
    dragStart.current = { x: e.clientX, y: e.clientY }
    panStart.current = { x: pan.x, y: pan.y }
  }, [zoom, pan])

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!dragging) return
    const dx = e.clientX - dragStart.current.x
    const dy = e.clientY - dragStart.current.y
    setPan({ x: panStart.current.x + dx, y: panStart.current.y + dy })
  }, [dragging])

  const handleMouseUp = useCallback(() => {
    setDragging(false)
  }, [])

  const handleDoubleClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation()
    if (zoom > 1) {
      resetTransform()
    } else {
      setZoom(2.5)
      setPan({ x: 0, y: 0 })
    }
  }, [zoom, resetTransform])

  const isVideo = mediaType === 'video' || /\.(mp4|mov|avi|webm|mkv|m4v)(\?|$)/i.test(imagePath)

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center"
      onClick={onClose}
    >
      <div className="absolute top-4 left-4 flex gap-2 z-10">
        {messageId && (
          <button
            onClick={(e) => {
              e.stopPropagation()
              window.wechatAPI.showItemInFolder(messageId).catch(() => {})
            }}
            className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white text-xs rounded-lg backdrop-blur-sm transition-colors"
            title="Show in File Explorer"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="inline mr-1">
              <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
            </svg>
            Show in Explorer
          </button>
        )}
        <button
          onClick={(e) => {
            e.stopPropagation()
            handleSave()
          }}
          className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white text-xs rounded-lg backdrop-blur-sm transition-colors"
          title="Save file"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="inline mr-1">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          Save
        </button>
        {!isVideo && zoom > 1 && (
          <button
            onClick={(e) => { e.stopPropagation(); resetTransform() }}
            className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white text-xs rounded-lg backdrop-blur-sm transition-colors"
            title="Reset zoom"
          >
            {Math.round(zoom * 100)}%
          </button>
        )}
      </div>
      <button
        onClick={onClose}
        className="absolute top-4 right-4 w-10 h-10 flex items-center justify-center text-white/80 hover:text-white text-2xl z-10"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
          <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
        </svg>
      </button>
      {isVideo ? (
        <video
          ref={videoRef}
          src={imagePath}
          controls
          className="max-w-[90vw] max-h-[90vh] rounded-lg"
          onClick={(e) => e.stopPropagation()}
        />
      ) : (
        <div
          className="max-w-[90vw] max-h-[90vh] overflow-hidden rounded-lg"
          style={{ cursor: zoom > 1 ? (dragging ? 'grabbing' : 'grab') : 'default' }}
          onClick={(e) => e.stopPropagation()}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onDoubleClick={handleDoubleClick}
        >
          <img
            src={imagePath}
            alt=""
            className="max-w-[90vw] max-h-[90vh] object-contain select-none"
            style={{
              transform: `scale(${zoom}) translate(${pan.x / zoom}px, ${pan.y / zoom}px)`,
              transition: dragging ? 'none' : 'transform 0.2s ease-out'
            }}
            draggable={false}
          />
        </div>
      )}
    </div>
  )
}
