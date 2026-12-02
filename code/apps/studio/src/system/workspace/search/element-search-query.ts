import type ElementSearchTypes from './element-search-types'

namespace ElementSearchQuery {
  const parseFilter = (
    token: string,
  ): ElementSearchTypes.Filter => {
    const exact = token.startsWith('!')
    const text = exact ? token.slice(1) : token
    return {
      exact,
      text,
      normalizedText: text.toLowerCase(),
    }
  }

  export const parse = (
    source: string,
  ): ElementSearchTypes.Query => {
    const tokens = source.split(' ')
    return {
      id: parseFilter(tokens[0] ?? ''),
      kind: parseFilter(tokens[1] ?? ''),
    }
  }

  const matches = (
    candidate: string,
    filter: ElementSearchTypes.Filter,
  ): boolean => {
    if (filter.normalizedText.length === 0) return true
    return filter.exact
      ? candidate === filter.normalizedText
      : candidate.includes(filter.normalizedText)
  }

  export const filter = (
    entries: readonly ElementSearchTypes.Entry[],
    source: string,
    mode: ElementSearchTypes.Mode = 'element-id',
  ): ElementSearchTypes.Entry[] => {
    if (mode === 'node-id') {
      const nodeIdSource = source.trim().replace(/^node-/i, '')
      if (nodeIdSource.length === 0) return entries.slice()
      if (!/^\d+$/.test(nodeIdSource)) return []

      const nodeId = Number(nodeIdSource)
      return entries.filter((entry) => entry.nodeId === nodeId)
    }

    const query = parse(source)
    return entries.filter((entry) => (
      matches(entry.normalizedIdText, query.id)
      && matches(entry.normalizedKind, query.kind)
    ))
  }

  export const highlight = (
    text: string,
    searchText: string,
  ): ElementSearchTypes.HighlightSegment[] => {
    if (searchText.length === 0) return [{ text, highlighted: false }]

    const normalizedText = text.toLowerCase()
    const normalizedSearchText = searchText.toLowerCase()
    // Some uppercase characters expand when lowercased, so their normalized
    // offsets no longer point to the same positions in the displayed text.
    const characterRanges: { start: number; end: number }[] = []
    if (normalizedText.length !== text.length) {
      let start = 0
      for (const character of text) {
        const end = start + character.length
        for (let i = 0; i < character.toLowerCase().length; i++) {
          characterRanges.push({ start, end })
        }
        start = end
      }
    }
    const segments: ElementSearchTypes.HighlightSegment[] = []
    let offset = 0
    let normalizedOffset = 0

    while (offset < text.length) {
      const matchIndex = normalizedText.indexOf(normalizedSearchText, normalizedOffset)
      if (matchIndex < 0) break
      normalizedOffset = matchIndex + normalizedSearchText.length
      const start = Math.max(offset, characterRanges[matchIndex]?.start ?? matchIndex)
      const end = characterRanges[normalizedOffset - 1]?.end ?? normalizedOffset
      if (start > offset) {
        segments.push({ text: text.slice(offset, start), highlighted: false })
      }
      if (end > start) segments.push({ text: text.slice(start, end), highlighted: true })
      offset = end
    }
    if (offset < text.length) segments.push({ text: text.slice(offset), highlighted: false })

    return segments.length > 0 ? segments : [{ text, highlighted: false }]
  }
}

export default ElementSearchQuery
