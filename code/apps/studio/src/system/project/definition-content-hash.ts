const comparisonVersion = 1

const canonicalJson = (value: unknown): string => {
  if (value == null || typeof value !== 'object') return JSON.stringify(value) ?? 'null'
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  const record = value as Record<string, unknown>
  return `{${Object.keys(record).sort()
    .filter((key) => record[key] !== undefined)
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
    .join(',')}}`
}

export const createDefinitionFingerprint = async (content: unknown) => {
  const json = canonicalJson(content)
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${comparisonVersion}\n${json}`))
  const hash = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  return { json, hash }
}

const isObject = (value: unknown): value is Record<string, unknown> => (
  value != null && typeof value === 'object' && !Array.isArray(value)
)

const firstDifference = (source: unknown, destination: unknown, path = ''): string | null => {
  if (source === destination) return null
  if (Array.isArray(source) && Array.isArray(destination)) {
    if (source.length !== destination.length) return `${path}.length`
    for (const [index, value] of source.entries()) {
      const difference = firstDifference(value, destination[index], `${path}[${index}]`)
      if (difference != null) return difference
    }
    return null
  }
  if (isObject(source) && isObject(destination)) {
    const keys = [...new Set([...Object.keys(source), ...Object.keys(destination)])].sort()
    for (const key of keys) {
      const nextPath = path === '' ? key : `${path}.${key}`
      if (Object.hasOwn(source, key) !== Object.hasOwn(destination, key)) return nextPath
      const difference = firstDifference(source[key], destination[key], nextPath)
      if (difference != null) return difference
    }
    return null
  }
  return path || 'definition'
}

export const compareDefinitionContent = async (source: unknown, destination: unknown): Promise<string | null> => {
  const [left, right] = await Promise.all([createDefinitionFingerprint(source), createDefinitionFingerprint(destination)])
  if (left.hash === right.hash && left.json === right.json) return null
  return firstDifference(JSON.parse(left.json), JSON.parse(right.json)) ?? 'definition'
}
