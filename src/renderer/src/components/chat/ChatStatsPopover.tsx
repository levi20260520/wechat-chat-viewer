import { useMemo, useCallback } from 'react'
import type { MessageDTO } from '../../../../shared/types/message'
import { MessageType } from '../../../../shared/types/message'
import { useAppStore } from '../../stores/app-store'
import { getSenderColor } from '../../utils/sender-color'

interface Props {
  messages: MessageDTO[]
  isGroup: boolean
  onClose: () => void
  onJumpToDate?: (timestamp: number) => void
}

const TYPE_LABELS: Record<number, string> = {
  [MessageType.TEXT]: 'Text',
  [MessageType.IMAGE]: 'Image',
  [MessageType.VIDEO]: 'Video',
  [MessageType.VOICE]: 'Voice',
  [MessageType.EMOJI]: 'Sticker',
  [MessageType.FILE_LINK_QUOTE]: 'File/Link',
  [MessageType.LOCATION]: 'Location',
  [MessageType.CARD]: 'Contact Card',
  [MessageType.SYSTEM]: 'System',
  [MessageType.SYSTEM_ACTION]: 'System'
}

function formatGap(seconds: number): string {
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const mins = Math.floor((seconds % 3600) / 60)
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${mins}m`
  if (mins > 0) return `${mins}m`
  return `${seconds}s`
}

const TYPE_COLORS: Record<number, string> = {
  [MessageType.TEXT]: '#3B82F6',
  [MessageType.IMAGE]: '#EF4444',
  [MessageType.VIDEO]: '#8B5CF6',
  [MessageType.VOICE]: '#F59E0B',
  [MessageType.EMOJI]: '#EC4899',
  [MessageType.FILE_LINK_QUOTE]: '#10B981',
  [MessageType.LOCATION]: '#06B6D4',
  [MessageType.CARD]: '#6366F1',
  [MessageType.SYSTEM]: '#9CA3AF',
  [MessageType.SYSTEM_ACTION]: '#9CA3AF'
}

export default function ChatStatsPopover({ messages, isGroup, onClose, onJumpToDate }: Props): JSX.Element {
  const showToast = useAppStore((s) => s.showToast)
  const stats = useMemo(() => {
    // Type breakdown
    const typeCounts: Record<number, number> = {}
    let total = 0
    for (const m of messages) {
      const t = m.type
      typeCounts[t] = (typeCounts[t] || 0) + 1
      total++
    }

    // Sort types by count descending
    const typeEntries = Object.entries(typeCounts)
      .map(([type, count]) => ({ type: parseInt(type, 10), count }))
      .sort((a, b) => b.count - a.count)

    // Group sender stats
    const senderCounts: Record<string, number> = {}
    for (const m of messages) {
      if (m.senderName) {
        senderCounts[m.senderName] = (senderCounts[m.senderName] || 0) + 1
      }
    }
    const topSenders = Object.entries(senderCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)

    // Most active date
    const dateCounts: Record<string, { count: number; timestamp: number }> = {}
    for (const m of messages) {
      const d = new Date(m.timestamp * 1000).toLocaleDateString()
      if (!dateCounts[d]) dateCounts[d] = { count: 0, timestamp: 0 }
      dateCounts[d].count++
      dateCounts[d].timestamp = Math.max(dateCounts[d].timestamp, m.timestamp)
    }
    let mostActiveDate = ''
    let mostActiveCount = 0
    let mostActiveTimestamp = 0
    for (const [date, { count, timestamp }] of Object.entries(dateCounts)) {
      if (count > mostActiveCount) {
        mostActiveCount = count
        mostActiveDate = date
        mostActiveTimestamp = timestamp
      }
    }

    // Date range
    const timestamps = messages.map((m) => m.timestamp).filter(Boolean)
    const firstTs = timestamps.length > 0 ? Math.min(...timestamps) : null
    const lastTs = timestamps.length > 0 ? Math.max(...timestamps) : null

    // Active days (unique dates with messages)
    const activeDays = new Set<string>()
    for (const ts of timestamps) {
      activeDays.add(new Date(ts * 1000).toDateString())
    }

    // Average per day
    let avgPerDay = 0
    if (firstTs && lastTs && firstTs !== lastTs) {
      const days = Math.max(1, Math.ceil((lastTs - firstTs) / 86400))
      avgPerDay = Math.round((total / days) * 10) / 10
    }

    // Hourly activity
    const hourCounts = new Array(24).fill(0)
    for (const m of messages) {
      if (m.timestamp) {
        const hour = new Date(m.timestamp * 1000).getHours()
        hourCounts[hour]++
      }
    }
    const maxHourCount = Math.max(...hourCounts, 1)

    // Day of week activity
    const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    const dowCounts = new Array(7).fill(0)
    for (const m of messages) {
      if (m.timestamp) {
        const dow = new Date(m.timestamp * 1000).getDay()
        dowCounts[dow]++
      }
    }
    const maxDowCount = Math.max(...dowCounts, 1)

    // Daily activity (last 30 days with messages)
    const dailyMap = new Map<string, number>()
    for (const m of messages) {
      if (m.timestamp) {
        const d = new Date(m.timestamp * 1000)
        const key = new Date(d.getFullYear(), d.getMonth(), d.getDate()).toDateString()
        dailyMap.set(key, (dailyMap.get(key) || 0) + 1)
      }
    }
    const dailyEntries = [...dailyMap.entries()]
      .sort((a, b) => new Date(a[0]).getTime() - new Date(b[0]).getTime())
    const maxDailyCount = Math.max(...dailyEntries.map(([, c]) => c), 1)
    // Show at most 60 bars (take last 60 if more)
    const dailySlice = dailyEntries.length > 60 ? dailyEntries.slice(-60) : dailyEntries

    // Longest gap between consecutive messages
    let longestGapSec = 0
    const gaps: number[] = []
    if (timestamps.length >= 2) {
      const sorted = [...timestamps].sort((a, b) => a - b)
      for (let i = 1; i < sorted.length; i++) {
        const gap = sorted[i] - sorted[i - 1]
        gaps.push(gap)
        if (gap > longestGapSec) longestGapSec = gap
      }
    }
    // Response time stats (median, avg)
    let responseAvg = 0
    let responseMedian = 0
    let responseMin = 0
    let responseMax = 0
    if (gaps.length > 0) {
      const sorted = [...gaps].sort((a, b) => a - b)
      responseMin = sorted[0]
      responseMax = sorted[sorted.length - 1]
      responseAvg = Math.round(sorted.reduce((a, b) => a + b, 0) / sorted.length)
      const mid = Math.floor(sorted.length / 2)
      responseMedian = sorted.length % 2 === 0
        ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
        : sorted[mid]
    }

    // Longest consecutive day streak
    let longestStreak = 0
    if (activeDays.size > 0) {
      const sortedDays = [...activeDays]
        .map((d) => new Date(d).getTime())
        .sort((a, b) => a - b)
      let currentStreak = 1
      longestStreak = 1
      for (let i = 1; i < sortedDays.length; i++) {
        const diff = (sortedDays[i] - sortedDays[i - 1]) / 86400000
        if (diff <= 1.5) {
          currentStreak++
          if (currentStreak > longestStreak) longestStreak = currentStreak
        } else {
          currentStreak = 1
        }
      }
    }

    // Word & character counts (text messages only)
    let totalChars = 0
    let totalWords = 0
    let textMsgCount = 0
    let longestText = ''
    let longestTextLen = 0
    for (const m of messages) {
      const text = m.content || m.displayText || ''
      if (m.type === 1 && text) {
        totalChars += text.length
        totalWords += text.split(/\s+/).filter(Boolean).length
        textMsgCount++
        if (text.length > longestTextLen) {
          longestTextLen = text.length
          longestText = text
        }
      }
    }
    const avgChars = textMsgCount > 0 ? Math.round(totalChars / textMsgCount) : 0
    const avgWords = textMsgCount > 0 ? Math.round((totalWords / textMsgCount) * 10) / 10 : 0

    return { total, typeEntries, topSenders, mostActiveDate, mostActiveCount, mostActiveTimestamp, firstTs, lastTs, avgPerDay, totalChars, totalWords, avgChars, avgWords, longestText, longestTextLen, hourCounts, maxHourCount, dowCounts, maxDowCount, dailySlice, maxDailyCount, activeDays: activeDays.size, longestGapSec, responseAvg, responseMedian, responseMin, responseMax, longestStreak }
  }, [messages])

  const handleCopyStats = useCallback(() => {
    const lines: string[] = ['Chat Statistics', '―'.repeat(20)]
    lines.push(`Total messages: ${stats.total.toLocaleString()}`)
    if (stats.firstTs && stats.lastTs) {
      lines.push(`Period: ${new Date(stats.firstTs * 1000).toLocaleDateString()} ~ ${new Date(stats.lastTs * 1000).toLocaleDateString()}`)
      lines.push(`Average: ${stats.avgPerDay} msgs/day`)
    }
    if (stats.mostActiveDate) {
      lines.push(`Most active: ${stats.mostActiveDate} (${stats.mostActiveCount} msgs)`)
    }
    if (stats.longestStreak > 0) {
      lines.push(`Longest streak: ${stats.longestStreak} day${stats.longestStreak !== 1 ? 's' : ''}`)
    }
    if (stats.responseMin > 0) {
      lines.push(`Response time — median: ${formatGap(stats.responseMedian)}, avg: ${formatGap(stats.responseAvg)}, fastest: ${formatGap(stats.responseMin)}, slowest: ${formatGap(stats.responseMax)}`)
    }
    lines.push('')
    lines.push('By Type:')
    for (const { type, count } of stats.typeEntries) {
      const pct = Math.round((count / stats.total) * 100)
      lines.push(`  ${TYPE_LABELS[type] || `Type ${type}`}: ${count.toLocaleString()} (${pct}%)`)
    }
    if (isGroup && stats.topSenders.length > 0) {
      lines.push('')
      lines.push('Top Senders:')
      for (const [name, count] of stats.topSenders) {
        lines.push(`  ${name}: ${count.toLocaleString()}`)
      }
    }
    if (stats.totalChars > 0) {
      lines.push('')
      lines.push('Text Stats:')
      lines.push(`  Total chars: ${stats.totalChars.toLocaleString()}`)
      lines.push(`  Total words: ${stats.totalWords.toLocaleString()}`)
      lines.push(`  Avg chars/msg: ${stats.avgChars.toLocaleString()}`)
      lines.push(`  Avg words/msg: ${stats.avgWords}`)
      if (stats.longestText) {
        const preview = stats.longestText.length > 80 ? stats.longestText.slice(0, 80) + '...' : stats.longestText
        lines.push(`  Longest: ${stats.longestTextLen} chars — "${preview}"`)
      }
    }
    navigator.clipboard.writeText(lines.join('\n')).then(() => showToast('Copied')).catch(() => {})
  }, [stats, isGroup, showToast])

  const handleSaveReport = useCallback(() => {
    const lines: string[] = ['Chat Statistics Report', '='.repeat(40)]
    lines.push(`Total messages: ${stats.total.toLocaleString()}`)
    if (stats.firstTs && stats.lastTs) {
      lines.push(`Period: ${new Date(stats.firstTs * 1000).toLocaleDateString()} ~ ${new Date(stats.lastTs * 1000).toLocaleDateString()}`)
      lines.push(`Average: ${stats.avgPerDay} msgs/day · ${stats.activeDays} active day${stats.activeDays !== 1 ? 's' : ''}`)
    }
    if (stats.mostActiveDate) {
      lines.push(`Most active: ${stats.mostActiveDate} (${stats.mostActiveCount} msgs)`)
    }
    if (stats.longestGapSec > 0) {
      lines.push(`Longest gap: ${formatGap(stats.longestGapSec)}`)
    }
    if (stats.longestStreak > 0) {
      lines.push(`Longest streak: ${stats.longestStreak} day${stats.longestStreak !== 1 ? 's' : ''}`)
    }
    if (stats.responseMin > 0) {
      lines.push(`Response time — median: ${formatGap(stats.responseMedian)}, avg: ${formatGap(stats.responseAvg)}, fastest: ${formatGap(stats.responseMin)}, slowest: ${formatGap(stats.responseMax)}`)
    }
    lines.push('')
    lines.push('By Type:')
    for (const { type, count } of stats.typeEntries) {
      const pct = Math.round((count / stats.total) * 100)
      lines.push(`  ${TYPE_LABELS[type] || `Type ${type}`}: ${count.toLocaleString()} (${pct}%)`)
    }
    if (isGroup && stats.topSenders.length > 0) {
      lines.push('')
      lines.push('Top Senders:')
      for (const [name, count] of stats.topSenders) {
        lines.push(`  ${name}: ${count.toLocaleString()}`)
      }
    }
    if (stats.totalChars > 0) {
      lines.push('')
      lines.push('Text Stats:')
      lines.push(`  Total chars: ${stats.totalChars.toLocaleString()}`)
      lines.push(`  Total words: ${stats.totalWords.toLocaleString()}`)
      lines.push(`  Avg chars/msg: ${stats.avgChars.toLocaleString()}`)
      lines.push(`  Avg words/msg: ${stats.avgWords}`)
      if (stats.longestText) {
        const preview = stats.longestText.length > 80 ? stats.longestText.slice(0, 80) + '...' : stats.longestText
        lines.push(`  Longest: ${stats.longestTextLen} chars — "${preview}"`)
      }
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `chat-stats-${stats.firstTs ? new Date(stats.firstTs * 1000).toISOString().slice(0, 10) : 'report'}.txt`
    a.click()
    URL.revokeObjectURL(url)
    showToast('Report saved')
  }, [stats, isGroup, showToast])

  return (
    <div
      className="absolute left-0 top-full mt-1 w-64 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg z-20 p-4"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-xs font-semibold text-gray-700 dark:text-gray-300">Chat Statistics</h4>
        <div className="flex items-center gap-0.5">
          <button
            onClick={handleCopyStats}
            className="p-0.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded text-gray-400 hover:text-gray-600"
            title="Copy stats"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
          </button>
          <button
            onClick={handleSaveReport}
            className="p-0.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded text-gray-400 hover:text-blue-500"
            title="Save report as .txt"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
          </button>
          <button
            onClick={onClose}
            className="p-0.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded text-gray-400"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
              <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
            </svg>
          </button>
        </div>
      </div>

      {/* Total */}
      <div className="text-2xl font-bold text-wechat-green mb-1">{stats.total.toLocaleString()}</div>
      <div className="text-[10px] text-gray-400 mb-3">total messages</div>

      {/* Date range */}
      {stats.firstTs && stats.lastTs && (
        <div className="text-[10px] text-gray-500 mb-3">
          <div>{new Date(stats.firstTs * 1000).toLocaleDateString()} ~ {new Date(stats.lastTs * 1000).toLocaleDateString()}</div>
          <div>{stats.avgPerDay} msgs/day · {stats.activeDays} active day{stats.activeDays !== 1 ? 's' : ''}</div>
          {stats.longestGapSec > 0 && (
            <div>Longest gap: {formatGap(stats.longestGapSec)}</div>
          )}
          {stats.longestStreak > 0 && (
            <div>Longest streak: {stats.longestStreak} day{stats.longestStreak !== 1 ? 's' : ''}</div>
          )}
        </div>
      )}

      {/* Most active date */}
      {stats.mostActiveDate && (
        <div className="text-[10px] text-gray-500 mb-3">
          Most active:{' '}
          {onJumpToDate && stats.mostActiveTimestamp ? (
            <button
              onClick={() => { onJumpToDate(stats.mostActiveTimestamp); onClose() }}
              className="font-medium text-wechat-green hover:text-emerald-600 underline transition-colors"
              title="Jump to this date"
            >
              {stats.mostActiveDate}
            </button>
          ) : (
            <span className="font-medium text-gray-700 dark:text-gray-300">{stats.mostActiveDate}</span>
          )}
          {' '}({stats.mostActiveCount} msgs)
        </div>
      )}

      {/* Response time */}
      {stats.responseMin > 0 && (
        <div className="mb-3">
          <div className="text-[10px] font-medium text-gray-500 mb-1.5 uppercase tracking-wide">Response Time</div>
          <div className="space-y-0.5 text-[10px] text-gray-500">
            <div className="flex justify-between">
              <span>Median</span>
              <span className="text-gray-700 dark:text-gray-300">{formatGap(stats.responseMedian)}</span>
            </div>
            <div className="flex justify-between">
              <span>Average</span>
              <span className="text-gray-700 dark:text-gray-300">{formatGap(stats.responseAvg)}</span>
            </div>
            <div className="flex justify-between">
              <span>Fastest</span>
              <span className="text-gray-700 dark:text-gray-300">{formatGap(stats.responseMin)}</span>
            </div>
            <div className="flex justify-between">
              <span>Slowest</span>
              <span className="text-gray-700 dark:text-gray-300">{formatGap(stats.responseMax)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Word/char stats */}
      {stats.totalChars > 0 && (
        <div className="mb-3">
          <div className="text-[10px] font-medium text-gray-500 mb-1.5 uppercase tracking-wide">Text Stats</div>
          <div className="space-y-0.5 text-[10px] text-gray-500">
            <div className="flex justify-between">
              <span>Total chars</span>
              <span className="text-gray-700 dark:text-gray-300">{stats.totalChars.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span>Total words</span>
              <span className="text-gray-700 dark:text-gray-300">{stats.totalWords.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span>Avg chars/msg</span>
              <span className="text-gray-700 dark:text-gray-300">{stats.avgChars.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span>Avg words/msg</span>
              <span className="text-gray-700 dark:text-gray-300">{stats.avgWords}</span>
            </div>
            {stats.longestText && (
              <div>
                <span className="block mb-0.5">Longest message</span>
                <div className="text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-900 rounded p-1.5 break-words leading-relaxed">
                  {stats.longestText.length > 120 ? stats.longestText.slice(0, 120) + '...' : stats.longestText}
                </div>
                <span className="text-gray-400">{stats.longestTextLen.toLocaleString()} chars</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Type breakdown */}
      <div className="mb-3">
        <div className="text-[10px] font-medium text-gray-500 mb-1.5 uppercase tracking-wide">By Type</div>
        <div className="space-y-1">
          {stats.typeEntries.map(({ type, count }) => {
            const pct = Math.round((count / stats.total) * 100)
            const color = TYPE_COLORS[type] || '#9CA3AF'
            return (
              <div key={type} className="flex items-center gap-2 text-[11px]">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: color }}
                />
                <span className="flex-1 text-gray-600 dark:text-gray-400">{TYPE_LABELS[type] || `Type ${type}`}</span>
                <span className="text-gray-400">{count.toLocaleString()}</span>
                <span className="text-gray-300 dark:text-gray-600 w-8 text-right">{pct}%</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Daily sparkline */}
      {stats.dailySlice!.length > 1 && (
        <div className="mb-3">
          <div className="text-[10px] font-medium text-gray-500 mb-1.5 uppercase tracking-wide">
            Activity ({stats.dailySlice!.length}d)
          </div>
          <div className="flex items-end gap-px h-10">
            {stats.dailySlice!.map(([dateStr, count], i) => {
              const height = Math.max(2, Math.round((count / stats.maxDailyCount!) * 100))
              return (
                <div
                  key={i}
                  className="flex-1 rounded-t-sm bg-wechat-green/60 hover:bg-wechat-green transition-colors cursor-default min-w-[3px]"
                  style={{ height: `${height}%` }}
                  title={`${new Date(dateStr).toLocaleDateString([], { month: 'short', day: 'numeric' })} · ${count} msg${count !== 1 ? 's' : ''}`}
                />
              )
            })}
          </div>
          <div className="flex items-center justify-between text-[8px] text-gray-400 mt-0.5">
            <span>{new Date(stats.dailySlice![0][0]).toLocaleDateString([], { month: 'short', day: 'numeric' })}</span>
            <span>max {stats.maxDailyCount}</span>
            <span>{new Date(stats.dailySlice![stats.dailySlice!.length - 1][0]).toLocaleDateString([], { month: 'short', day: 'numeric' })}</span>
          </div>
        </div>
      )}

      {/* Hourly activity */}
      <div className="mb-3">
        <div className="text-[10px] font-medium text-gray-500 mb-1.5 uppercase tracking-wide">By Hour</div>
        <div className="flex items-end gap-px h-12">
          {stats.hourCounts!.map((count, hour) => {
            const height = count > 0 ? Math.max(2, Math.round((count / stats.maxHourCount!) * 100)) : 0
            return (
              <div
                key={hour}
                className="flex-1 rounded-t-sm bg-wechat-green/60 hover:bg-wechat-green transition-colors cursor-default"
                style={{ height: `${height}%` }}
                title={`${hour}:00 · ${count} msg${count !== 1 ? 's' : ''}`}
              />
            )
          })}
        </div>
        <div className="flex items-center justify-between text-[8px] text-gray-400 mt-0.5">
          <span>0h</span><span>6h</span><span>12h</span><span>18h</span>
        </div>
      </div>

      {/* Day of week activity */}
      <div className="mb-3">
        <div className="text-[10px] font-medium text-gray-500 mb-1.5 uppercase tracking-wide">By Day of Week</div>
        <div className="flex items-end gap-px h-12">
          {stats.dowCounts!.map((count, dow) => {
            const height = count > 0 ? Math.max(2, Math.round((count / stats.maxDowCount!) * 100)) : 0
            const isWeekend = dow === 0 || dow === 6
            return (
              <div
                key={dow}
                className={`flex-1 rounded-t-sm transition-colors cursor-default ${isWeekend ? 'bg-wechat-green/30 hover:bg-wechat-green/50' : 'bg-wechat-green/60 hover:bg-wechat-green'}`}
                style={{ height: `${height}%` }}
                title={`${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][dow]} · ${count} msg${count !== 1 ? 's' : ''}`}
              />
            )
          })}
        </div>
        <div className="flex items-center justify-between text-[8px] text-gray-400 mt-0.5">
          {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
      </div>

      {/* Top senders (group only) */}
      {isGroup && stats.topSenders.length > 0 && (
        <div>
          <div className="text-[10px] font-medium text-gray-500 mb-1.5 uppercase tracking-wide">Top Senders</div>
          <div className="space-y-1">
            {stats.topSenders.map(([name, count]) => (
              <div key={name} className="flex items-center gap-2 text-[11px]">
                <span className={`font-medium flex-1 truncate ${getSenderColor(name)}`}>{name}</span>
                <span className="text-gray-400">{count.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!isGroup && (
        <div className="text-[10px] text-gray-400 text-center mt-2">
          {stats.total > 0 ? 'Personal conversation' : 'No messages loaded yet'}
        </div>
      )}
    </div>
  )
}
