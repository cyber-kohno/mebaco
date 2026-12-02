import type TreeNode from '@system/model/tree/tree-node'

namespace DebugLog {
  export type Kind = 'debug-log'
  export const levels = ['debug', 'info', 'warn', 'error', 'off'] as const
  export type Level = typeof levels[number]
  export type Scope = 'self' | 'subtree'

  export type Override = {
    nodeId: number
    level: Level
    scope: Scope
  }

  export type Element = {
    kind: Kind
    level: Level
    overrides: Override[]
  }

  type LogNode = TreeNode.Node & { element: Element }

  export const findNode = (node: TreeNode.Node): LogNode | undefined => {
    if (node.element.kind === 'debug-log') return node as LogNode
    for (const child of node.children) {
      const found = findNode(child)
      if (found != null) return found
    }
  }

  export const parseLevel = (value: string): Level => {
    switch (value) {
      case 'debug':
      case 'info':
      case 'warn':
      case 'error':
      case 'off':
        return value
      default:
        return 'info'
    }
  }

  export const create = (): Element => ({
    kind: 'debug-log',
    level: 'info',
    overrides: [],
  })
}

export default DebugLog
