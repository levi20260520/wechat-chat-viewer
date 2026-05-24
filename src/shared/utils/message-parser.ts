/**
 * Parse BytesExtra buffer to extract media file paths.
 * WeChat stores media attachment info as a protobuf-like structure in BytesExtra.
 *
 * For the MVP, we do a simple scan for file paths and image references.
 * Full protobuf parsing can be added later for richer data extraction.
 */
export function parseMediaPaths(extraData: Uint8Array | null): string[] {
  if (!extraData || extraData.length === 0) return []

  const paths: string[] = []

  try {
    const text = new TextDecoder('utf-8', { fatal: false }).decode(extraData)

    // Look for common file path patterns in the extra data
    const pathPatterns = [
      /FileStorage[^\x00-\x1f]+\.(jpg|png|gif|mp4|avi|pdf|doc|docx|xls|xlsx)/gi,
      /[A-Za-z]:\\[^\x00-\x1f]+\.(jpg|png|gif|mp4|avi)/gi,
      /\/[^\x00-\x1f]+\.(jpg|png|gif|mp4|avi)/gi
    ]

    for (const pattern of pathPatterns) {
      const matches = text.matchAll(pattern)
      for (const match of matches) {
        paths.push(match[0])
      }
    }
  } catch {
    // Ignore parse errors
  }

  return [...new Set(paths)]
}

/**
 * Parse system message XML to extract human-readable text.
 * WeChat system messages wrap content in various XML structures.
 */
export function parseSystemMessage(content: string): string {
  if (!content) return ''

  // Try CDATA first
  const cdataMatch = content.match(/<!\[CDATA\[([\s\S]*?)\]\]>/)
  if (cdataMatch) {
    const cdata = cdataMatch[1].trim()
    if (cdata) return cdata
  }

  // Try common text-containing tags
  const textTags = ['voicetext', 'text', 'title', 'des', 'content']
  for (const tag of textTags) {
    const match = content.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'))
    if (match && match[1].trim()) {
      const text = match[1].replace(/<[^>]+>/g, '').trim()
      if (text) return text
    }
  }

  // Strip all XML tags
  const stripped = content.replace(/<[^>]+>/g, '').replace(/<!\[CDATA\[|]]>/g, '').trim()
  if (stripped) return stripped

  return content
}

/**
 * Parse location message XML (Type 48) to extract location name, address, and coordinates.
 */
export function parseLocationContent(content: string): { name: string; address: string; lat: number | null; lng: number | null } | null {
  if (!content) return null
  const label = extractAttr(content, 'label')
  const poiname = extractAttr(content, 'poiname')
  const name = poiname || label || ''
  if (!name) return null
  const latStr = extractAttr(content, 'lat') || extractAttr(content, 'latitude')
  const lngStr = extractAttr(content, 'lng') || extractAttr(content, 'lon') || extractAttr(content, 'longitude')
  const lat = latStr ? parseFloat(latStr) : null
  const lng = lngStr ? parseFloat(lngStr) : null
  return {
    name,
    address: poiname && label ? label : '',
    lat: lat && !isNaN(lat) ? lat : null,
    lng: lng && !isNaN(lng) ? lng : null
  }
}

/**
 * Parse contact card message XML (Type 42) to extract shared contact info.
 */
export function parseContactCardContent(content: string): { nickname: string; username: string; alias: string } | null {
  if (!content) return null
  const nickname = extractAttr(content, 'nickname') || extractAttr(content, 'NickName')
  const username = extractAttr(content, 'username') || extractAttr(content, 'UserName')
  const alias = extractAttr(content, 'alias') || extractAttr(content, 'Alias')
  if (!nickname && !username) return null
  return {
    nickname: nickname || '',
    username: username || '',
    alias: alias || ''
  }
}

function extractAttr(xml: string, attr: string): string {
  const match = xml.match(new RegExp(`${attr}\\s*=\\s*["']([^"']*)["']`, 'i'))
  return match ? match[1].trim() : ''
}

/**
 * Parse XML-structured message content for Type=3 (image), Type=43 (video), Type=49 (file/link/quote).
 */
export function parseXmlContent(content: string): {
  type: string
  title: string
  description: string
  url: string
  thumburl: string
  [key: string]: string
} {
  const result: Record<string, string> = { type: '', title: '', description: '', url: '', thumburl: '' }

  const extract = (tag: string): string => {
    const match = content.match(new RegExp(`<${tag}>(.*?)</${tag}>`, 's'))
    return match ? match[1].trim() : ''
  }

  result.type = extract('type')
  result.title = extract('title')
  result.description = extract('des')
  result.url = extract('url')
  result.thumburl = extract('thumburl')
  result.size = extract('size') || extract('filesize') || extract('fileSize')
  result['md5'] = extract('md5')

  return result as typeof result
}
