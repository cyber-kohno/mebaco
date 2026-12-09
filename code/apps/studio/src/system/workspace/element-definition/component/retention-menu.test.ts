import { describe, expect, it, vi } from 'vitest'
import { get } from 'svelte/store'
import type ActionMenuState from '@system/ui/action-menu/action-menu-state'
import type TreeNode from '@system/model/tree/tree-node'
import Block from '@system/model/block/block'
import BlockElementDefinition from '@system/workspace/element-definition/block/block-element-definition'
import RetentionElement from '@system/model/component/retention'
import Style from '@system/model/view/style/style'
import Styles from '@system/model/declaration/styles'
import Tag from '@system/model/view/tag'
import ElementEditSchema from '@system/workspace/element-editor/element-edit-schema'
import { elementDialogStore } from '@system/workspace/element-editor/element-dialog-store'
import StyleElementDefinition from '@system/workspace/element-definition/view/style/style-element-definition'
import StylesElementDefinition from '@system/workspace/element-definition/declaration/styles-element-definition'
import RetentionActions from '@system/workspace/tree/context-menu/retention-actions'
import RetentionElementDefinition from './retention-element-definition'

vi.mock('@system/workspace/tree/state', () => ({
  default: {
    addChild: vi.fn(),
    removeNode: vi.fn(),
    transformNode: vi.fn(),
  },
}))

const expectStatementMenu = (
  items: readonly ActionMenuState.Item[],
  index: number,
) => {
  const statement = items[index]
  expect(statement).toMatchObject({ type: 'parent', label: 'Add statement' })
  if (statement?.type !== 'parent') return
  expect(statement.children.map((item) => item.label)).toEqual(['Action', 'Transition'])
}

const createTree = () => {
  const block: TreeNode.Node & { element: Block.Element } = {
    id: 3,
    element: Block.create(),
    isOpen: true,
    children: [],
  }
  const retention: TreeNode.Node & { element: RetentionElement.Element } = {
    id: 2,
    element: RetentionElement.create(),
    isOpen: true,
    children: [block],
  }
  const root: TreeNode.Node = {
    id: 1,
    element: { kind: 'project' },
    isOpen: true,
    children: [retention],
  }
  return { root, retention, block }
}

describe('Retention statement menu', () => {
  it('groups Action and Transition under Add statement on Retention', () => {
    const { root, retention } = createTree()
    const items = RetentionElementDefinition.definition.getContextMenu({
      element: retention.element,
      node: retention,
      parentNode: root,
      rootNode: root,
    })

    expect(items.map((item) => item.label)).toEqual([
      'Add declare',
      'Add statement',
      'Add directive',
      'Add block',
    ])
    expectStatementMenu(items, 1)
  })

  it('uses the same statement menu in a Block under Retention', () => {
    const { root, retention, block } = createTree()
    const items = BlockElementDefinition.definition.getContextMenu({
      element: block.element,
      node: block,
      parentNode: retention,
      rootNode: root,
    })

    expect(items.map((item) => item.label)).toEqual([
      'Modify',
      'Add declare',
      'Add statement',
      'Add directive',
      'Add block',
      'Delete',
    ])
    expectStatementMenu(items, 2)
  })
})

const createStyleNode = (id: number, name: string) => ({
  id,
  element: Style.create(name, [], [], `internal-${id}`),
  isOpen: true,
  children: [],
})

const getStyleIdField = () => {
  const field = get(elementDialogStore)?.schema.fields.find((field) => field.key === 'id')
  if (field?.type !== 'text') throw new Error('Missing Style Id field')
  return field
}

const createTagWithRetention = (id: number) => {
  const retention: TreeNode.Node = {
    id: id + 1, element: RetentionElement.create(), isOpen: true, children: [],
  }
  const elements: TreeNode.Node = {
    id: id + 2, element: { kind: 'elements' }, isOpen: true, children: [],
  }
  const tag: TreeNode.Node = {
    id, element: Tag.create('div', ''), isOpen: true, children: [retention, elements],
  }
  return { tag, retention, elements }
}

describe('Style ID validation', () => {
  it('allows the same ID in sibling Tags but rejects it in ancestor and descendant Retentions', async () => {
    const { root } = createTree()
    const outer = createTagWithRetention(10)
    const first = createTagWithRetention(20)
    const second = createTagWithRetention(30)
    const nested = createTagWithRetention(40)
    root.children.push(outer.tag)
    outer.elements.children.push(first.tag, second.tag)
    first.elements.children.push(nested.tag)
    first.retention.children.push(createStyleNode(50, 'panel'))

    try {
      for (const [target, error] of [
        [second.retention, null],
        [outer.retention, 'Already exists.'],
        [nested.retention, 'Already exists.'],
      ] as const) {
        const menu = RetentionActions.createAddDeclareMenu(target.id, root)
        const action = menu.children.find((item) => item.label === 'Style')
        if (action?.type !== 'action') throw new Error('Missing Style action')
        await action.callback()
        expect(ElementEditSchema.validateText(getStyleIdField(), 'panel')).toBe(error)
      }
    } finally {
      elementDialogStore.set(null)
    }
  })

  it('reserves existing display IDs and uses internal IDs for inherited styles', async () => {
    const { root, retention, block } = createTree()
    block.children.push(createStyleNode(4, 'panel'))
    const menu = RetentionActions.createAddDeclareMenu(retention.id, root)
    const action = menu.children.find((item) => item.label === 'Style')
    if (action?.type !== 'action') throw new Error('Missing Style action')

    try {
      await action.callback()
      const fields = get(elementDialogStore)?.schema.fields
      const id = getStyleIdField()

      expect(ElementEditSchema.validateText(id, 'panel')).toBe('Already exists.')
      expect(ElementEditSchema.validateText(id, 'internal-4')).toBeNull()
      expect(fields?.find((field) => field.key === 'bases')).toMatchObject({
        options: [{ value: 'internal-4', label: 'panel' }],
      })
    } finally {
      elementDialogStore.set(null)
    }
  })

  it('rejects a shared Style ID already declared in a nested Block', async () => {
    const { root, block } = createTree()
    block.children.push(createStyleNode(4, 'panel'))
    const styles = { id: 5, element: Styles.create(), isOpen: true, children: [] }
    root.children.push(styles)
    const action = StylesElementDefinition.definition.getContextMenu({
      element: styles.element,
      node: styles,
      parentNode: root,
      rootNode: root,
    }).find((item) => item.label === 'Add style')
    if (action?.type !== 'action') throw new Error('Missing Add style action')

    try {
      await action.callback()
      const id = getStyleIdField()
      expect(ElementEditSchema.validateText(id, 'panel')).toBe('Already exists.')
      expect(ElementEditSchema.validateText(id, 'accent')).toBeNull()
    } finally {
      elementDialogStore.set(null)
    }
  })

  it('rejects a cross-hierarchy rename and lets older duplicates keep their current ID', async () => {
    const { root, retention, block } = createTree()
    const style = createStyleNode(4, 'panel')
    retention.children.push(style)
    block.children.push(createStyleNode(5, 'panel'), createStyleNode(6, 'accent'))
    const action = StyleElementDefinition.definition.getContextMenu({
      element: style.element,
      node: style,
      parentNode: retention,
      rootNode: root,
    }).find((item) => item.label === 'Modify')
    if (action?.type !== 'action') throw new Error('Missing Modify action')

    try {
      await action.callback()
      const id = getStyleIdField()
      expect(ElementEditSchema.validateText(id, 'accent')).toBe('Already exists.')
      expect(ElementEditSchema.validateText(id, 'panel')).toBeNull()
    } finally {
      elementDialogStore.set(null)
    }
  })
})
