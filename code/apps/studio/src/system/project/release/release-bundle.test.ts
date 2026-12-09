import { describe, expect, it } from 'vitest'
import type TreeNode from '@system/model/tree/tree-node'
import ReleaseBundle from './release-bundle'

const node = (
  id: number,
  element: TreeNode.Node['element'],
  children: TreeNode.Node[] = [],
): TreeNode.Node => ({ id, element, isOpen: true, children })

const appNode = (
  nodeId: number,
  id: string,
  appId: string,
  componentId: string,
  transitionIds: string[],
  resourceIds: string[],
): TreeNode.Node => node(nodeId, { kind: 'app', id, appId }, [
  node(nodeId + 1, { kind: 'entry', componentId, propBindings: [] }),
  node(nodeId + 2, { kind: 'imports' }, [
    node(nodeId + 3, { kind: 'transitions', appIds: transitionIds }),
    node(nodeId + 4, { kind: 'resource-imports', resourceIds }),
  ]),
  node(nodeId + 5, { kind: 'declares' }, [
    node(nodeId + 6, { kind: 'components' }, [
      node(nodeId + 7, { kind: 'component', id: `${id}Main`, componentId }),
    ]),
  ]),
])

describe('Release Bundle dependency analysis', () => {
  it('collects transitive Apps and their imported Resources', () => {
    const launcher: TreeNode.Node['element'] = {
      kind: 'launcher', launcherId: 'launcher-uuid', argumentBindings: [],
      id: 'production',
      appId: 'app-a',
    }
    const root = node(1, { kind: 'project' }, [
      node(2, { kind: 'launchers' }, [node(3, launcher)]),
      node(10, { kind: 'apps' }, [
        appNode(20, 'app-a', 'app-a', 'component-a', ['app-b'], ['resource-a']),
        appNode(40, 'app-b', 'app-b', 'component-b', [], ['resource-b']),
      ]),
      node(60, { kind: 'common' }, [
        node(61, { kind: 'resources' }, [
          node(62, { kind: 'text-resource', id: 'input', resourceId: 'resource-a', access: 'read' }),
          node(63, { kind: 'sqlite-resource', id: 'database', resourceId: 'resource-b', access: 'read', create: false }),
        ]),
      ]),
    ])

    const result = ReleaseBundle.analyze(root, ['launcher-uuid'])

    expect(result.errors).toEqual([])
    expect(result.launchers.map((item) => item.element.id)).toEqual(['production'])
    expect(result.apps.map((item) => item.element.id)).toEqual(['app-a', 'app-b'])
    expect(result.resources.map((item) => item.element.id)).toEqual(['input', 'database'])
  })

  it('reports empty Bundles and broken references', () => {
    const empty = ReleaseBundle.analyze(node(1, { kind: 'project' }), [])
    expect(empty.errors).toEqual(['Bundle must contain at least one Launcher.'])

    const broken = ReleaseBundle.analyze(node(1, { kind: 'project' }), ['missing'])
    expect(broken.errors).toContain('Bundle references a missing Launcher (missing).')
  })

  it('rejects a legacy Transition in Common / Declares during Bundle analysis', () => {
    const transition = node(42, { kind: 'transition', appId: 'app-a', argumentBindings: [] })
    const root = node(1, { kind: 'project' }, [
      node(2, { kind: 'launchers' }, [node(3, {
        kind: 'launcher', launcherId: 'launcher-uuid', id: 'production', appId: 'app-a', argumentBindings: [],
      })]),
      node(10, { kind: 'apps' }, [appNode(20, 'app-a', 'app-a', 'component-a', [], [])]),
      node(40, { kind: 'common' }, [
        node(41, { kind: 'declares' }, [transition]),
      ]),
    ])

    expect(ReleaseBundle.analyze(root, ['launcher-uuid']).errors)
      .toEqual(['node-42: Transition requires App Imports and is unavailable in Common / Declares.'])

    transition.disabled = true
    expect(ReleaseBundle.analyze(root, ['launcher-uuid']).errors).toEqual([])
  })

  it('rejects runtime-only Component failures before release', () => {
    const app = appNode(20, 'app-a', 'app-a', 'component-a', [], [])
    const component = app.children[2].children[0].children[0]
    const cycle = node(31, { kind: 'component-use', componentId: 'component-a', propBindings: [] })
    const brokenReference = node(34, { kind: 'component-use', componentId: 'removed-component', propBindings: [] })
    const transition = node(35, { kind: 'transition', appId: 'missing-app', argumentBindings: [] })
    const backup = node(32, { kind: 'tag', tagName: 'div', comment: '', styles: [], attributes: [] }, [
      node(33, { kind: 'elements' }, [brokenReference, transition]),
    ])
    component.children.push(node(30, { kind: 'elements' }, [cycle, backup]))
    const root = node(1, { kind: 'project' }, [
      node(2, { kind: 'launchers' }, [node(3, {
        kind: 'launcher', launcherId: 'launcher-uuid', id: 'production',
        appId: 'app-a', argumentBindings: [],
      })]),
      node(10, { kind: 'apps' }, [app]),
    ])

    expect(ReleaseBundle.analyze(root, ['launcher-uuid']).errors).toEqual(expect.arrayContaining([
      'Component cycle: app-aMain -> app-aMain.',
      "Component 'app-aMain' references a Component that is not in the release package (removed-component).",
      "App 'app-a' uses a Transition target that is not imported (missing-app).",
    ]))

    cycle.disabled = true
    backup.disabled = true
    expect(ReleaseBundle.analyze(root, ['launcher-uuid']).errors).toEqual([])
  })
})
