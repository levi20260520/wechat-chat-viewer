const SENDER_COLORS = [
  'text-blue-500', 'text-emerald-500', 'text-orange-500', 'text-pink-500',
  'text-purple-500', 'text-cyan-500', 'text-amber-600', 'text-indigo-500',
  'text-teal-500', 'text-rose-500', 'text-lime-600', 'text-violet-500'
]

const SENDER_BG_COLORS = [
  '#3B82F6', '#10B981', '#F97316', '#EC4899',
  '#8B5CF6', '#06B6D4', '#D97706', '#6366F1',
  '#14B8A6', '#F43F5E', '#65A30D', '#7C3AED'
]

function hashString(s: string): number {
  let hash = 0
  for (let i = 0; i < s.length; i++) {
    hash = ((hash << 5) - hash + s.charCodeAt(i)) | 0
  }
  return Math.abs(hash)
}

export function getSenderColor(name: string): string {
  return SENDER_COLORS[hashString(name) % SENDER_COLORS.length]
}

export function getSenderAvatarBg(name: string): string {
  return SENDER_BG_COLORS[hashString(name) % SENDER_BG_COLORS.length]
}
