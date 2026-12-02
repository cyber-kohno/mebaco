import type DebugLog from '@system/model/debug/debug-log'

export type DraftOverride = Omit<DebugLog.Override, 'nodeId'> & { nodeId: string }

export const parseNodeId = (text: string): number | null => {
  const value = text.trim()
  const nodeId = Number(value)
  return /^\d+$/.test(value) && Number.isSafeInteger(nodeId) && nodeId > 0 ? nodeId : null
}

export const readDrafts = (value: string): DraftOverride[] => JSON.parse(value || '[]')

export const readOverrides = (value: string): DebugLog.Override[] => readDrafts(value).map((draft) => {
  const nodeId = parseNodeId(draft.nodeId)
  if (nodeId == null) throw new Error('Enter a positive whole number for each node ID.')
  return { ...draft, nodeId }
})
