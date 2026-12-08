import { describe, expect, it, vi } from 'vitest'
import { render } from 'svelte/server'
import type TreeNode from '@system/model/tree/tree-node'
import ElementRegistry from '@system/workspace/element-definition/element-registry'
import App from '@system/model/app/app'
import Asset from '@system/model/asset/asset'
import ComponentElement from '@system/model/component/component'
import ComponentUseElement from '@system/model/component/component-use'
import TagElement from '@system/model/view/tag'
import ElementTreeLabel from '@system/workspace/tree/label/ElementTreeLabel.svelte'

vi.mock('@system/workspace/tree/state', () => ({
  default: {
    addChild: vi.fn(),
    removeNode: vi.fn(),
    updateElement: vi.fn(),
  },
}))

const node = (
  id: number,
  element: TreeNode.Node['element'],
  children: TreeNode.Node[] = [],
): TreeNode.Node => ({ id, element, children, isOpen: true })

describe('hierarchy text', () => {
  it('uses element-specific text and falls back to kind', () => {
    const component = node(5, ComponentElement.create('UserCard', 'component-uuid'))
    const componentUse = node(8, {
      ...ComponentUseElement.create(),
      componentId: 'component-uuid',
    })
    const tag = node(9, TagElement.create('div', ''))
    const app = node(2, App.create('admin-app', 'app-uuid'), [
      node(3, { kind: 'declares' }, [
        node(4, { kind: 'components' }, [component]),
      ]),
      node(6, ComponentElement.create('Page', 'page-uuid'), [
        node(7, { kind: 'elements' }, [componentUse, tag]),
      ]),
    ])
    const root = node(1, { kind: 'project' }, [node(10, { kind: 'apps' }, [app])])

    expect(ElementRegistry.getHierarchyText(root, root)).toBe('project')
    expect(ElementRegistry.getHierarchyText(root, app)).toBe('admin-app')
    expect(ElementRegistry.getHierarchyText(root, component)).toBe('UserCard')
    expect(ElementRegistry.getHierarchyText(root, tag)).toBe('<div>')
    expect(ElementRegistry.getHierarchyText(root, componentUse)).toBe('<UserCard>')
  })

  it('shows an empty component placeholder when the reference cannot be resolved', () => {
    const componentUse = node(2, {
      ...ComponentUseElement.create(),
      componentId: 'missing-component',
    })
    const root = node(1, { kind: 'project' }, [componentUse])

    expect(ElementRegistry.getHierarchyText(root, componentUse)).toBe('<->')
  })
})

describe('Asset tree labels', () => {
  it.each([
    ['file', 'File', 'product.png'],
    ['directory', 'Folder', 'images'],
    ['file', 'File', null],
  ] as const)('renders the %s type, ID, and imported name when available', (type, label, name) => {
    const element = Asset.create('productAsset', type)
    if (name != null) element.content = { name, hash: 'hash', files: [], directories: [] }
    const { body } = render(ElementTreeLabel, { props: { element } })
    expect(body).toContain('data-tone="master">Asset</span>')
    expect(body).toMatch(new RegExp(`class="type[^"]*">${label}</span>\\s*<span>productAsset</span>`))
    if (name != null) expect(body).toContain(`[${name}]`)
    else expect(body).not.toContain('class="name')
  })
})
