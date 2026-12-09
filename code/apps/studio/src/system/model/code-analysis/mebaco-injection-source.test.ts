import { describe, expect, it } from 'vitest'
import type MebacoElement from '@system/model/element/element'
import type TreeNode from '@system/model/tree/tree-node'
import MebacoInjectionSource from './mebaco-injection-source'
import MonacoInjection from './monaco-injection'
import TypeExpression from '@system/model/type-system/type-expression'
import SignatureDefinition from '@system/model/type-system/signature/signature-definition'
import ts from 'typescript'

const node = (
  id: number,
  element: MebacoElement.Element,
  children: TreeNode.Node[] = [],
): TreeNode.Node => ({ id, element, isOpen: true, children })

const inlineFunction = (
  id: string,
  definition: SignatureDefinition.Definition = SignatureDefinition.create(),
): MebacoElement.Element => ({
  kind: 'function',
  id,
  signature: { mode: 'inline', definition },
  implementation: { mode: 'procedure' },
})

const referFunction = (
  id: string,
  signatureTypeId: string,
): MebacoElement.Element => ({
  kind: 'function',
  id,
  signature: { mode: 'refer', signatureTypeId },
  implementation: { mode: 'procedure' },
})

it('types HTTP route callbacks and checks host label literals', () => {
  const action = node(2, { kind: 'action', comment: '', source: '' })
  const project = node(1, { kind: 'project' }, [action])
  const declarations = MebacoInjectionSource.createForNode(project, action.id, 'action')
  const input = 'script.ts'
  const script = [
    declarations,
    "const routes = [{ method: 'GET', path: '/', handler: () => ({ status: 200 }) }] as const",
    "$httpServer.start(4310, { hostLabel: 'inventory-v2', routes })",
    "const dynamicLabel = '' as string",
    '$httpServer.start(4310, { hostLabel: dynamicLabel, routes })',
    "$httpServer.start(4310, { hostLabel: 'tools.localhost', routes })",
    "$httpServer.start(4310, { hostLabel: '-tools', routes })",
    "$httpServer.start(4310, { routes: [{ method: 'GET', path: '/', handler: ({ query }) => ({ status: 200, body: query.tag?.[0] }) }] })",
    "$httpServer.start(4310, { routes: [{ method: 'GET', path: '/', handler: async ({ query }) => ({ status: 200, body: query.tag?.[0]?.toUpperCase() }) }] })",
    "$httpServer.start(4310, { routes: [{ method: 'GET', path: '/', handler: 'listItems' }] })",
    "$httpServer.start(4310, { routes: [{ method: 'GET', path: '/', handler: ({ query }) => ({ status: query.tag?.[0] }) }] })",
  ].join('\n')
  const options = { target: ts.ScriptTarget.ESNext, types: [], strict: true }
  const host = ts.createCompilerHost(options)
  const getSourceFile = host.getSourceFile.bind(host)
  host.getSourceFile = (path, ...args) => path === input
    ? ts.createSourceFile(input, script, options.target, true)
    : getSourceFile(path, ...args)
  const program = ts.createProgram([input], options, host)
  const source = program.getSourceFile(input)!
  const diagnostics = program.getSemanticDiagnostics(source).filter(({ start }) => start != null && start > declarations.length)
  expect(diagnostics.map(({ start }) => source.getLineAndCharacterOfPosition(start!).line)).toEqual([
    script.split('\n').length - 6,
    script.split('\n').length - 5,
    script.split('\n').length - 2,
    script.split('\n').length - 1,
  ])
})

it('completes and type-checks only imported Directory Resource IDs for HTTP static files', () => {
  const directory = (nodeId: number, id: string) => node(nodeId, {
    kind: 'directory-resource',
    id,
    resourceId: `${id}-resource-id`,
    permissions: { access: 'read', deleteFile: false, text: null, sqlite: null },
  })
  const action = node(9, { kind: 'action', comment: '', source: '' })
  const functionNode = node(10, inlineFunction('start'))
  const project = node(1, { kind: 'project' }, [
    node(2, { kind: 'common' }, [node(3, { kind: 'resources' }, [
      directory(4, 'work'),
      directory(5, 'reports'),
      directory(6, 'privateFiles'),
      node(7, { kind: 'text-resource', id: 'settings', resourceId: 'settings-resource-id', access: 'read' }),
    ])]),
    node(11, { kind: 'apps' }, [
      node(8, { kind: 'app', appId: 'app-id', id: 'app' }, [
        node(12, { kind: 'imports' }, [node(13, {
          kind: 'resource-imports', resourceIds: ['work-resource-id', 'reports-resource-id', 'settings-resource-id'],
        })]),
        action,
        functionNode,
      ]),
      node(14, { kind: 'app', appId: 'empty-app-id', id: 'emptyApp' }, [
        node(15, { kind: 'action', comment: '', source: '' }),
      ]),
    ]),
  ])

  const actionSource = MebacoInjectionSource.createForNode(project, action.id, 'action')
  const codeSource = MebacoInjectionSource.createForNode(project, functionNode.id, 'code')
  const emptyAppSource = MebacoInjectionSource.createForNode(project, 15, 'action')
  expect(codeSource).toContain('type MebacoHttpDirectoryResourceId = "work" | "reports";')
  expect(emptyAppSource).toContain('type MebacoHttpDirectoryResourceId = never;')

  const input = 'script.ts'
  const ids = ['work', 'reports', 'privateFiles', 'settings', 'missing', 'work-resource-id', '']
  const script = [actionSource, ...ids.map((id) => (
    `$httpServer.start(4310, { staticSource: { resourceId: '${id}', path: '.' } })`
  ))].join('\n')
  const languageService = ts.createLanguageService({
    ...ts.sys,
    useCaseSensitiveFileNames: () => ts.sys.useCaseSensitiveFileNames,
    getCompilationSettings: () => ({ target: ts.ScriptTarget.ESNext, types: [], strict: true }),
    getScriptFileNames: () => [input],
    getScriptVersion: () => '0',
    getScriptSnapshot: (path) => {
      const source = path === input ? script : ts.sys.readFile(path)
      return source == null ? undefined : ts.ScriptSnapshot.fromString(source)
    },
    getDefaultLibFileName: ts.getDefaultLibFilePath,
  })
  const completionPosition = script.lastIndexOf("resourceId: ''") + "resourceId: '".length
  const completions = languageService.getCompletionsAtPosition(input, completionPosition, {})
  const diagnostics = languageService.getSemanticDiagnostics(input)
  languageService.dispose()

  expect(completions?.entries.map(({ name }) => name).sort()).toEqual(['reports', 'work'])
  expect(diagnostics.map(({ file, start }) => (
    file!.getLineAndCharacterOfPosition(start!).line - actionSource.split('\n').length
  ))).toEqual([2, 3, 4, 5, 6])
})

describe('MebacoInjectionSource Loop variables', () => {
  it('injects readonly Common and App constants in declaration order', () => {
    const first = node(9, {
      kind: 'constant', id: 'divisions',
      typeSetting: { type: 'explicit', valueType: { type: 'number' }, nullable: false },
      source: '4',
    })
    const second = node(10, {
      kind: 'constant', id: 'pieceSize',
      typeSetting: { type: 'explicit', valueType: { type: 'number' }, nullable: false },
      source: '$const.puzzleSize / $const.divisions',
    })
    const state = node(13, {
      kind: 'state', id: 'pieces', valueType: { type: 'number' }, nullable: false,
      initial: { type: 'formula', source: '$const.pieceSize' },
    })
    const root = node(1, { kind: 'project' }, [
      node(2, { kind: 'common' }, [
        node(3, { kind: 'declares' }, [node(4, { kind: 'constants' }, [
          node(5, {
            kind: 'constant', id: 'puzzleSize',
            typeSetting: { type: 'explicit', valueType: { type: 'number' }, nullable: false },
            source: '640',
          }),
        ])]),
      ]),
      node(6, { kind: 'apps' }, [
        node(7, { kind: 'app', appId: 'app-id', id: 'app' }, [
          node(8, { kind: 'declares' }, [node(11, { kind: 'constants' }, [first, second])]),
          node(12, { kind: 'store' }, [node(14, { kind: 'states' }, [state])]),
        ]),
      ]),
    ])

    const constantSource = MebacoInjectionSource.createForNode(root, second.id, 'expression')
    expect(constantSource).toContain('readonly puzzleSize: number;')
    expect(constantSource).toContain('readonly divisions: number;')
    expect(constantSource).not.toContain('readonly pieceSize: number;')
    expect(constantSource).not.toContain('declare var $state:')

    const stateSource = MebacoInjectionSource.createForNode(root, state.id, 'expression')
    expect(stateSource).toContain('readonly pieceSize: number;')
  })
  it('injects Promise result and error bindings only into their own branches', () => {
    const thenAction = node(6, { kind: 'action', comment: '', source: '$var.result' })
    const catchAction = node(8, { kind: 'action', comment: '', source: '$var.error' })
    const promise = node(4, {
      kind: 'promise', id: 'result',
      resultType: { valueType: { type: 'number' }, nullable: false },
      source: 'Promise.resolve(1)',
    }, [
      node(5, { kind: 'promise-then' }, [thenAction]),
      node(7, { kind: 'promise-catch', id: 'error' }, [catchAction]),
    ])
    const root = node(1, { kind: 'project' }, [
      node(2, inlineFunction('load'), [
        node(3, { kind: 'function-procedure' }, [promise]),
      ]),
    ])

    const thenSource = MebacoInjectionSource.createForNode(root, thenAction.id, 'action')
    expect(thenSource).toContain('readonly result: number;')
    expect(thenSource).not.toContain('readonly error: unknown;')

    const catchSource = MebacoInjectionSource.createForNode(root, catchAction.id, 'action')
    expect(catchSource).toContain('readonly error: unknown;')
    expect(catchSource).not.toContain('readonly result: number;')
  })

  it('does not inject App State while editing a Common Style', () => {
    const commonStyleNode = node(8, {
      kind: 'style',
      styleId: 'rect-style-id',
      id: 'rect',
      rules: [],
      bases: [],
    }, [
      node(9, { kind: 'style-params' }, [
        node(10, {
          kind: 'style-param',
          parameterId: 'width-parameter-id',
          id: 'width',
          valueType: 'number',
        }),
      ]),
    ])
    const rootNode = node(1, { kind: 'project' }, [
      node(2, { kind: 'apps' }, [
        node(3, { kind: 'app', appId: 'main-common-app-id', id: 'main' }, [
          node(4, { kind: 'store' }, [
            node(5, { kind: 'states' }, [
              node(6, {
                kind: 'state',
                id: 'data',
                valueType: TypeExpression.createReference(['data-type']),
                nullable: false,
                initial: { type: 'default' },
              }),
            ]),
          ]),
          node(7, {
            kind: 'object-type',
            typeId: 'data-type',
            id: 'Data',
            baseObjectIds: [],
            properties: [],
          }),
        ]),
      ]),
      node(11, { kind: 'common' }, [commonStyleNode]),
    ])

    const source = MebacoInjectionSource.createForNode(
      rootNode,
      commonStyleNode.id,
      'expression',
    )

    expect(source).not.toContain('declare var $state:')
    expect(source).toContain('width: number;')
    expect(source).not.toContain('data: Data;')
    expect(source).not.toContain('type Data')
  })

  it('injects color Style Parameters as strings', () => {
    const styleNode = node(2, {
      kind: 'style',
      styleId: 'button-style-id',
      id: 'button',
      rules: [],
      bases: [],
    }, [
      node(3, { kind: 'style-params' }, [
        node(4, {
          kind: 'style-param',
          parameterId: 'accent-parameter-id',
          id: 'accent',
          valueType: 'color',
          defaultValue: '#66ccff',
        }),
      ]),
    ])
    const rootNode = node(1, { kind: 'project' }, [styleNode])

    const source = MebacoInjectionSource.createForNode(rootNode, styleNode.id, 'expression')

    expect(source).toContain('accent: string;')
    expect(source).not.toContain('accent: color;')
  })

  it('injects ordered Style Locals and Style Parameters into their own scope', () => {
    const first = node(5, {
      kind: 'variable', id: 'first', binding: 'const',
      typeSetting: { type: 'explicit', valueType: { type: 'number' }, nullable: false },
      source: '$param.seed',
    })
    const second = node(6, {
      kind: 'variable', id: 'second', binding: 'const',
      typeSetting: { type: 'inferred' }, source: '$local.first + 1',
    })
    const styleNode = node(2, {
      kind: 'style', styleId: 'calculated-style-id', id: 'calculated', rules: [], bases: [],
    }, [
      node(3, { kind: 'style-params' }, [node(4, {
        kind: 'style-param', parameterId: 'seed-id', id: 'seed', valueType: 'number',
      })]),
      node(7, { kind: 'style-locals' }, [first, second]),
    ])
    const rootNode = node(1, { kind: 'project' }, [styleNode])

    const styleSource = MebacoInjectionSource.createForNode(
      rootNode,
      styleNode.id,
      'expression',
    )
    expect(styleSource).toContain('seed: number;')
    expect(styleSource).toContain('readonly first: number;')
    expect(styleSource).toContain('readonly second: number;')

    const secondSource = MebacoInjectionSource.createForNode(
      rootNode,
      second.id,
      'expression',
    )
    expect(secondSource).toContain('seed: number;')
    expect(secondSource).toContain('readonly first: number;')
    expect(secondSource).not.toContain('readonly second:')
  })

  it('injects a concrete action event type when provided', () => {
    const tagNode = node(2, {
      kind: 'tag',
      tagName: 'button',
      comment: '',
      styles: [],
      attributes: [],
    })
    const rootNode = node(1, { kind: 'project' }, [tagNode])

    const source = MebacoInjectionSource.createForNode(
      rootNode,
      tagNode.id,
      'action',
      false,
      'MouseEvent',
    )

    expect(source).toContain('declare var $event: MouseEvent;')
    expect(source).toContain('afterRender(callback: () => void): () => void;')
  })

  it('does not inject an Event outside an event action', () => {
    const tagNode = node(2, {
      kind: 'tag',
      tagName: 'button',
      comment: '',
      styles: [],
      attributes: [],
    })
    const rootNode = node(1, { kind: 'project' }, [tagNode])

    const source = MebacoInjectionSource.createForNode(rootNode, tagNode.id, 'action')

    expect(source).not.toContain('declare var $event:')
    expect(source).toContain('getRef(refKey: string): HTMLElement | null;')
    expect(source).toContain('declare var $invalidate: (partialKey: string) => void;')
    expect(source).not.toContain('afterRender(callback: () => void)')
  })

  it('does not inject empty namespaces into expressions', () => {
    const tagNode = node(2, {
      kind: 'tag',
      tagName: 'div',
      comment: '',
      styles: [],
      attributes: [],
    })
    const rootNode = node(1, { kind: 'project' }, [tagNode])

    const source = MebacoInjectionSource.createForNode(rootNode, tagNode.id, 'expression')
    const namespaceRoots = [
      '$args',
      '$launch',
      '$state',
      '$param',
      '$props',
      '$var',
      '$fn',
      '$system',
      '$invalidate',
      '$event',
    ]

    namespaceRoots.forEach((name) => expect(source).not.toContain(`declare var ${name}:`))
  })

  it('injects Launch Arguments and Component Props when available', () => {
    const textNode = node(10, {
      kind: 'text',
      source: { type: 'formula', source: '$launch.userId + $props.offset' },
    })
    const componentNode = node(7, { kind: 'component', componentId: 'main-component-id', id: 'Main' }, [
      node(8, { kind: 'props' }, [
        node(9, {
          kind: 'value-prop',
          propId: 'offset-prop',
          id: 'offset',
          valueType: TypeExpression.createPrimitive('number'),
          nullable: false,
        }),
      ]),
      node(11, { kind: 'elements' }, [textNode]),
    ])
    const rootNode = node(1, { kind: 'project' }, [
      node(2, { kind: 'apps' }, [
        node(3, { kind: 'app', appId: 'main-app-id', id: 'main' }, [
          node(4, { kind: 'launch-options' }, [
            node(5, { kind: 'launch-arguments' }, [
              node(6, {
                kind: 'launch-argument',
                propId: 'user-id-prop-id',
                id: 'userId',
                valueType: TypeExpression.createPrimitive('string'),
                nullable: false,
              }),
            ]),
          ]),
          componentNode,
        ]),
      ]),
    ])

    const source = MebacoInjectionSource.createForNode(rootNode, textNode.id, 'expression')

    expect(source).toContain('declare var $launch: {\n  userId: string;\n};')
    expect(source).toContain('declare var $props: {\n  offset: number;\n};')
  })

  it('adds ancestor Loop bindings to $var', () => {
    const textNode = node(3, {
      kind: 'text',
      source: { type: 'formula', source: '$var.item' },
    })
    const loopNode = node(2, {
      kind: 'loop',
      mode: 'collection',
      collectionSource: '["first"]',
      itemId: 'item',
      indexId: 'index',
    }, [textNode])
    const rootNode = node(1, { kind: 'project' }, [loopNode])

    const source = MebacoInjectionSource.createForNode(
      rootNode,
      textNode.id,
      'expression',
    )

    expect(source).toContain('item: string;')
    expect(source).toContain('index: number;')
  })

  it('includes the target Loop only while creating its child', () => {
    const loopNode = node(2, {
      kind: 'loop',
      mode: 'count',
      countSource: '2',
      indexId: 'i',
    })
    const rootNode = node(1, { kind: 'project' }, [loopNode])

    const ownSource = MebacoInjectionSource.createForNode(
      rootNode,
      loopNode.id,
      'expression',
    )
    const childSource = MebacoInjectionSource.createForNode(
      rootNode,
      loopNode.id,
      'expression',
      true,
    )

    expect(ownSource).not.toContain('i: number;')
    expect(childSource).toContain('i: number;')
  })

  it('injects Component-local States for nodes inside the component', () => {
    const textNode = node(9, {
      kind: 'text',
      source: { type: 'formula', source: '$state.localCount' },
    })
    const componentNode = node(3, { kind: 'component', componentId: 'main-local-component-id', id: 'Main' }, [
      node(4, { kind: 'props' }),
      node(5, { kind: 'store' }, [
        node(6, { kind: 'states' }, [
          node(7, {
            kind: 'state',
            id: 'localCount',
            valueType: TypeExpression.createPrimitive('number'),
            nullable: false,
            initial: { type: 'default' },
          }),
        ]),
      ]),
      node(8, { kind: 'retention' }),
      node(10, { kind: 'elements' }, [textNode]),
    ])
    const rootNode = node(1, { kind: 'project' }, [
      node(2, { kind: 'apps' }, [
        node(11, { kind: 'app', appId: 'main-local-app-id', id: 'main' }, [componentNode]),
      ]),
    ])

    const source = MebacoInjectionSource.createForNode(rootNode, textNode.id, 'expression')

    expect(source).toContain('localCount: number;')
  })

  it('infers a Collection item from the project State and Object declarations', () => {
    const textNode = node(5, {
      kind: 'text',
      source: { type: 'formula', source: '$var.user.name' },
    })
    const loopNode = node(4, {
      kind: 'loop',
      mode: 'collection',
      collectionSource: '$state.users',
      itemId: 'user',
      indexId: 'index',
    }, [textNode])
    const rootNode = node(1, { kind: 'project' }, [
      node(2, {
        kind: 'object-type',
        typeId: 'user-type',
        id: 'User',
        baseObjectIds: [],
        properties: [TypeExpression.createProperty(
          'name',
          TypeExpression.createPrimitive('string'),
        )],
      }),
      node(3, {
        kind: 'state',
        id: 'users',
        valueType: TypeExpression.wrapArray(
          TypeExpression.createReference(['user-type']),
          1,
        ),
        nullable: false,
        initial: { type: 'default' },
      }),
      loopNode,
    ])

    const source = MebacoInjectionSource.createForNode(
      rootNode,
      textNode.id,
      'expression',
    )

    expect(source).toContain('type User = {')
    expect(source).toContain('user: $type.User;')
  })

  it('injects ordered Retention Variables with const and let bindings', () => {
    const textNode = node(6, {
      kind: 'text',
      source: { type: 'formula', source: '$var.label' },
    })
    const retentionNode = node(2, { kind: 'retention' }, [
      node(3, {
        kind: 'variable', id: 'count', binding: 'const',
        typeSetting: { type: 'inferred' }, source: '1',
      }),
      node(4, {
        kind: 'variable', id: 'label', binding: 'let',
        typeSetting: { type: 'explicit', valueType: TypeExpression.createPrimitive('string'), nullable: false },
        source: '`Count: ${$var.count}`',
      }),
    ])
    const tagNode = node(1, {
      kind: 'tag', tagName: 'div', comment: '', styles: [], attributes: [],
    }, [retentionNode, node(5, { kind: 'elements' }, [textNode])])

    const source = MebacoInjectionSource.createForNode(
      tagNode,
      textNode.id,
      'expression',
    )

    expect(source).toContain('readonly count: 1;')
    expect(source).toContain('label: string;')
  })

  it('injects deeply readonly State inside Retention but not inside a Function', () => {
    const retentionAction = node(8, { kind: 'action', comment: '', source: '' })
    const functionAction = node(12, { kind: 'action', comment: '', source: '' })
    const functionNode = node(9, inlineFunction('update'), [
      node(10, { kind: 'function-procedure' }, [functionAction]),
    ])
    const retentionNode = node(7, { kind: 'retention' }, [
      retentionAction,
      functionNode,
    ])
    const rootNode = node(1, { kind: 'project' }, [
      node(2, {
        kind: 'state',
        id: 'data',
        valueType: TypeExpression.createObject([
          TypeExpression.createProperty(
            'count',
            TypeExpression.createPrimitive('number'),
          ),
        ]),
        nullable: false,
        initial: { type: 'default' },
      }),
      retentionNode,
    ])

    const retentionSource = MebacoInjectionSource.createForNode(
      rootNode,
      retentionAction.id,
      'action',
    )
    const functionSource = MebacoInjectionSource.createForNode(
      rootNode,
      functionAction.id,
      'action',
    )

    expect(retentionSource).toContain('type $MebacoDeepReadonly<T> =')
    expect(retentionSource).toContain(
      'declare var $state: $MebacoDeepReadonly<{',
    )
    expect(functionSource).not.toContain('$MebacoDeepReadonly')
    expect(functionSource).toContain('declare var $state: {')
  })

  it('only exposes earlier Variables while editing a Retention child', () => {
    const first = node(3, {
      kind: 'variable', id: 'first', binding: 'const',
      typeSetting: { type: 'inferred' }, source: '1',
    })
    const second = node(4, {
      kind: 'variable', id: 'second', binding: 'const',
      typeSetting: { type: 'inferred' }, source: '$var.first + 1',
    })
    const rootNode = node(1, { kind: 'project' }, [
      node(2, { kind: 'retention' }, [first, second]),
    ])

    const source = MebacoInjectionSource.createForNode(rootNode, second.id, 'expression')

    expect(source).toContain('readonly first: 1;')
    expect(source).not.toContain('readonly second:')
  })

  it('exposes existing Variables while creating a Retention child', () => {
    const retentionNode = node(2, { kind: 'retention' }, [
      node(3, {
        kind: 'variable', id: 'value', binding: 'const',
        typeSetting: { type: 'inferred' }, source: '1',
      }),
    ])
    const rootNode = node(1, { kind: 'project' }, [retentionNode])

    const source = MebacoInjectionSource.createForNode(
      rootNode,
      retentionNode.id,
      'action',
      true,
    )

    expect(source).toContain('readonly value: 1;')
  })

  it('treats Blocks as transparent sequential containers', () => {
    const insideAction = node(5, { kind: 'action', comment: '', source: '' })
    const blockNode = node(3, { kind: 'block', label: '' }, [
      node(4, {
        kind: 'variable', id: 'value', binding: 'let',
        typeSetting: { type: 'explicit', valueType: { type: 'number' }, nullable: false },
        source: '1',
      }),
      insideAction,
    ])
    const afterAction = node(6, { kind: 'action', comment: '', source: '' })
    const rootNode = node(1, { kind: 'project' }, [
      node(2, { kind: 'retention' }, [blockNode, afterAction]),
    ])

    const insideSource = MebacoInjectionSource.createForNode(
      rootNode,
      insideAction.id,
      'action',
    )
    const afterSource = MebacoInjectionSource.createForNode(
      rootNode,
      afterAction.id,
      'action',
    )

    expect(insideSource).toContain('value: number;')
    expect(afterSource).toContain('value: number;')
  })
})

describe('MebacoInjectionSource Function scope', () => {
  it('does not inject $args into a Function without Arguments', () => {
    const actionNode = node(5, { kind: 'action', comment: '', source: '' })
    const functionNode = node(2, inlineFunction('run'), [
      node(4, { kind: 'function-procedure' }, [actionNode]),
    ])
    const rootNode = node(1, { kind: 'project' }, [functionNode])

    const source = MebacoInjectionSource.createForNode(rootNode, actionNode.id, 'action')

    expect(source).not.toContain('declare var $args:')
    expect(source).toContain('declare var $system:')
  })

  it('injects the resolved type of an awaited async Variable initializer', () => {
    const loadNode = node(3, inlineFunction(
      'load',
      SignatureDefinition.create(
        true,
        [],
        { valueType: { type: 'number' }, nullable: false },
      ),
    ), [node(4, { kind: 'function-procedure' })])
    const loadedVariable = node(7, {
      kind: 'variable', id: 'loaded', binding: 'const',
      typeSetting: { type: 'inferred' }, source: 'await $fn.load()',
    })
    const actionNode = node(8, {
      kind: 'action', comment: '', source: '$state.value = $var.loaded',
    })
    const consumerNode = node(5, inlineFunction(
      'consume',
      SignatureDefinition.create(true),
    ), [
      node(6, { kind: 'function-procedure' }, [loadedVariable, actionNode]),
    ])
    const rootNode = node(1, { kind: 'project' }, [
      node(2, { kind: 'common' }, [
        node(9, { kind: 'declares' }, [
          node(10, { kind: 'functions' }, [loadNode, consumerNode]),
        ]),
      ]),
    ])

    const source = MebacoInjectionSource.createForNode(
      rootNode,
      actionNode.id,
      'action',
    )

    expect(source).toContain('readonly loaded: number;')
  })

  it('injects arguments, async, and return type from a Refer Function Signature', () => {
    const actionNode = node(8, { kind: 'action', comment: '', source: '' })
    const referNode = node(6, referFunction('load', 'load-signature'), [
      node(7, { kind: 'function-procedure' }, [actionNode]),
    ])
    const rootNode = node(1, { kind: 'project' }, [
      node(2, { kind: 'common' }),
      node(3, { kind: 'apps' }, [
        node(4, { kind: 'app', appId: 'refer-app-id', id: 'app' }, [
          node(5, { kind: 'declares' }, [
            node(9, { kind: 'types' }, [
              node(10, {
                kind: 'signature-type', typeId: 'load-signature', id: 'LoadSignature',
                async: true,
                parameters: [{ parameterId: 'id-parameter', id: 'id', valueType: { type: 'string' }, nullable: false }],
                returnType: { valueType: { type: 'number' }, nullable: false },
              }),
            ]),
            node(11, { kind: 'functions' }, [referNode]),
          ]),
        ]),
      ]),
    ])

    const source = MebacoInjectionSource.createForNode(rootNode, actionNode.id, 'action')

    expect(source).toContain('declare var $args: {\n  id: string;\n};')
    expect(source).toContain('load(id: string): Promise<number>;')
  })

  it('injects typed Arguments and visible Function signatures', () => {
    const actionNode = node(11, { kind: 'action', comment: '', source: '' })
    const calculateNode = node(7, inlineFunction(
      'calculate',
      SignatureDefinition.create(
        false,
        [SignatureDefinition.createParameter('count', { type: 'number' }, false, 'count-id')],
        { valueType: { type: 'number' }, nullable: false },
      ),
    ), [
      node(10, { kind: 'function-procedure' }, [actionNode]),
    ])
    const loadNode = node(12, inlineFunction(
      'loadUser',
      SignatureDefinition.create(
        true,
        [SignatureDefinition.createParameter('id', { type: 'string' }, false, 'id-id')],
        {
          valueType: TypeExpression.createReference(['user-type']),
          nullable: true,
        },
      ),
    ), [
      node(15, { kind: 'function-procedure' }),
    ])
    const rootNode = node(1, { kind: 'project' }, [
      node(2, { kind: 'common' }),
      node(3, { kind: 'apps' }, [
        node(4, { kind: 'app', appId: 'inline-app-id', id: 'app' }, [
          node(5, { kind: 'declares' }, [
            node(6, { kind: 'types' }, [
              node(16, {
                kind: 'object-type',
                typeId: 'user-type',
                id: 'User',
                baseObjectIds: [],
                properties: [],
              }),
            ]),
            node(17, { kind: 'functions' }, [calculateNode, loadNode]),
          ]),
        ]),
      ]),
    ])

    const source = MebacoInjectionSource.createForNode(
      rootNode,
      actionNode.id,
      'action',
    )

    expect(source).toContain('declare var $args: {\n  count: number;\n};')
    expect(source).toContain('calculate(count: number): number;')
    expect(source).toContain('loadUser(id: string): Promise<$type.User | null>;')
  })

  it('injects preceding outer and local Procedure Variables', () => {
    const target = node(8, { kind: 'action', comment: '', source: '' })
    const inner = node(5, inlineFunction('inner'), [
      node(7, { kind: 'function-procedure' }, [
        node(9, {
          kind: 'variable', id: 'local', binding: 'const',
          typeSetting: { type: 'explicit', valueType: { type: 'number' }, nullable: false },
          source: '1',
        }),
        target,
      ]),
    ])
    const outer = node(2, inlineFunction('outer'), [
      node(4, { kind: 'function-procedure' }, [
        node(10, {
          kind: 'variable', id: 'captured', binding: 'let',
          typeSetting: { type: 'explicit', valueType: { type: 'string' }, nullable: false },
          source: "''",
        }),
        inner,
      ]),
    ])
    const rootNode = node(1, { kind: 'project' }, [outer])

    const source = MebacoInjectionSource.createForNode(rootNode, target.id, 'action')

    expect(source).toContain('captured: string;')
    expect(source).toContain('readonly local: number;')
  })

  it('injects typed transition accessors for other Apps in Actions only', () => {
    const target = node(8, { kind: 'action', comment: '', source: '' })
    const currentApp = node(3, { kind: 'app', appId: 'current-app-id', id: 'current-app' }, [
      node(4, { kind: 'launch-options' }),
      node(5, { kind: 'imports' }, [
        node(6, { kind: 'transitions', appIds: ['details-app-id'] }),
      ]),
      target,
    ])
    const otherApp = node(20, { kind: 'app', appId: 'details-app-id', id: 'user-details' }, [
      node(21, { kind: 'launch-options' }, [
        node(22, { kind: 'launch-arguments' }, [
          node(23, {
            kind: 'launch-argument',
            propId: 'details-user-id-prop-id',
            id: 'userId',
            valueType: { type: 'number' },
            nullable: false,
          }),
        ]),
      ]),
    ])
    const rootNode = node(1, { kind: 'project' }, [
      node(2, { kind: 'apps' }, [currentApp, otherApp]),
    ])

    const source = MebacoInjectionSource.createForNode(rootNode, target.id, 'action')

    expect(source).toContain(
      'declare var $transition: {\n  userDetails(launchValues: {\n    userId: number;\n  }): void;\n};',
    )
    expect(source).not.toContain('currentApp(')
    expect(MebacoInjectionSource.createForNode(rootNode, target.id, 'expression'))
      .not.toContain('$transition')
  })

  it('does not expose $args to Function Code', () => {
    const functionNode = node(2, inlineFunction(
      'run',
      SignatureDefinition.create(
        false,
        [SignatureDefinition.createParameter('value', { type: 'number' }, false, 'value-id')],
      ),
    ))
    const rootNode = node(1, { kind: 'project' }, [functionNode])

    const source = MebacoInjectionSource.createForNode(rootNode, functionNode.id, 'code')

    expect(source).not.toContain('declare var $args:')
  })

  it('makes defaulted and nullable transition arguments optional', () => {
    const target = node(8, { kind: 'action', comment: '', source: '' })
    const currentApp = node(3, { kind: 'app', appId: 'current-app-id', id: 'current-app' }, [
      node(4, { kind: 'launch-options' }),
      node(5, { kind: 'imports' }, [
        node(6, { kind: 'transitions', appIds: ['details-app-id'] }),
      ]),
      target,
    ])
    const otherApp = node(20, { kind: 'app', appId: 'details-app-id', id: 'user-details' }, [
      node(21, { kind: 'launch-options' }, [
        node(22, { kind: 'launch-arguments' }, [
          node(23, {
            kind: 'launch-argument', propId: 'mode-prop-id', id: 'mode',
            valueType: { type: 'string' }, nullable: false,
            defaultValue: { type: 'literal', value: 'view' },
          }),
          node(24, {
            kind: 'launch-argument', propId: 'filter-prop-id', id: 'filter',
            valueType: { type: 'string' }, nullable: true,
          }),
        ]),
      ]),
    ])
    const rootNode = node(1, { kind: 'project' }, [
      node(2, { kind: 'apps' }, [currentApp, otherApp]),
    ])

    const source = MebacoInjectionSource.createForNode(rootNode, target.id, 'action')

    expect(source).toContain(
      'userDetails(launchValues?: {\n    mode?: string;\n    filter?: string | null;\n  }): void;',
    )
  })

  it('does not inject transition when the current App has no peer App', () => {
    const target = node(4, { kind: 'action', comment: '', source: '' })
    const rootNode = node(1, { kind: 'project' }, [
      node(2, { kind: 'apps' }, [node(3, { kind: 'app', appId: 'only-app-id', id: 'only' }, [target])]),
    ])

    const source = MebacoInjectionSource.createForNode(rootNode, target.id, 'action')

    expect(source).not.toContain('$transition')
  })

  it('injects Resources into Actions and Function Code, but not Expressions', () => {
    const action = node(20, { kind: 'action', comment: '', source: '' })
    const functionNode = node(21, inlineFunction('load'))
    const rootNode = node(1, { kind: 'project' }, [
      node(2, { kind: 'common' }, [
        node(3, { kind: 'resources' }, [
          node(4, {
            kind: 'directory-resource',
            resourceId: 'workspace-resource-id',
            id: 'workspace',
            permissions: {
              access: 'read-write',
              deleteFile: true,
              text: { access: 'read', pattern: '**/*' },
              sqlite: { access: 'read-write', pattern: '**/*.db', create: true },
            },
          }),
          node(5, {
            kind: 'text-resource',
            resourceId: 'settings-resource-id',
            id: 'settings',
            access: 'read-write',
          }),
          node(6, {
            kind: 'sqlite-resource',
            resourceId: 'database-resource-id',
            id: 'database',
            access: 'read',
            create: false,
          }),
        ]),
      ]),
      action,
      functionNode,
    ])

    const actionSource = MebacoInjectionSource.createForNode(rootNode, action.id, 'action')
    const codeSource = MebacoInjectionSource.createForNode(rootNode, functionNode.id, 'code')
    const expressionSource = MebacoInjectionSource.createForNode(rootNode, action.id, 'expression')

    expect(actionSource).toContain('declare var $resource: {')
    expect(codeSource).toContain('declare var $resource: {')
    expect(expressionSource).not.toContain('$resource')
    expect(actionSource).toContain('settings: $MebacoWritableTextResource;')
    expect(actionSource).toContain('database: $MebacoReadonlySqliteResource;')
    expect(actionSource).toContain('read(encoding?: $MebacoTextEncoding): Promise<string>;')
    expect(actionSource).toContain('write(text: string, encoding?: $MebacoTextEncoding): Promise<void>;')
    expect(actionSource).toContain('open(): Promise<{}>;')
    expect(actionSource).toContain('declare var $log: {')
    expect(codeSource).toContain('info(...values: unknown[]): void;')
    expect(expressionSource).not.toContain('$log')
  })

  it('exposes only the APIs allowed by each Directory Resource', () => {
    const action = node(20, { kind: 'action', comment: '', source: '' })
    const rootNode = node(1, { kind: 'project' }, [
      node(2, { kind: 'resources' }, [
        node(3, {
          kind: 'directory-resource',
          resourceId: 'readonly-resource-id',
          id: 'readonlyWorkspace',
          permissions: {
            access: 'read',
            deleteFile: false,
            text: null,
            sqlite: null,
          },
        }),
        node(4, {
          kind: 'directory-resource',
          resourceId: 'writable-resource-id',
          id: 'writableWorkspace',
          permissions: {
            access: 'read-write',
            deleteFile: false,
            text: { access: 'read-write', pattern: '**/*.txt' },
            sqlite: { access: 'read', pattern: '**/*.db', create: false },
          },
        }),
      ]),
      action,
    ])

    const source = MebacoInjectionSource.createForNode(rootNode, action.id, 'action')
    const readonlyDeclaration = source.slice(
      source.indexOf('readonlyWorkspace:'),
      source.indexOf('writableWorkspace:'),
    )
    const writableDeclaration = source.slice(source.indexOf('writableWorkspace:'))

    expect(readonlyDeclaration).toContain('exists(relativePath: string): Promise<boolean>;')
    expect(readonlyDeclaration).toContain('list(relativePath?: string): Promise<$MebacoDirectoryEntry[]>;')
    expect(readonlyDeclaration).toContain('glob(pattern: string): Promise<$MebacoDirectoryEntry[]>;')
    expect(readonlyDeclaration).not.toContain('createFile(')
    expect(readonlyDeclaration).not.toContain('text(')
    expect(readonlyDeclaration).not.toContain('sqlite(')
    expect(writableDeclaration).toContain('renameFile(')
    expect(writableDeclaration).toContain('copyFile(')
    expect(writableDeclaration).toContain('createDir(')
    expect(writableDeclaration).toContain('createFile(')
    expect(writableDeclaration).not.toContain('deleteFile(')
    expect(writableDeclaration).toContain('text(relativePath: string): $MebacoWritableTextResource;')
    expect(writableDeclaration).toContain('sqlite(relativePath: string): $MebacoReadonlySqliteResource;')
  })

  it('injects only Resources imported by the owning App', () => {
    const action = node(20, { kind: 'action', comment: '', source: '' })
    const rootNode = node(1, { kind: 'project' }, [
      node(2, { kind: 'common' }, [
        node(3, { kind: 'resources' }, [
          node(4, {
            kind: 'text-resource', resourceId: 'selected-id', id: 'selected', access: 'read',
          }),
          node(5, {
            kind: 'text-resource', resourceId: 'hidden-id', id: 'hidden', access: 'read',
          }),
        ]),
      ]),
      node(6, { kind: 'apps' }, [
        node(7, { kind: 'app', appId: 'app-id', id: 'app' }, [
          node(8, { kind: 'imports' }, [
            node(9, { kind: 'transitions', appIds: [] }),
            node(10, { kind: 'resource-imports', resourceIds: ['selected-id'] }),
          ]),
          action,
        ]),
      ]),
    ])

    const source = MebacoInjectionSource.createForNode(rootNode, action.id, 'action')

    expect(source).toContain('selected: $MebacoReadonlyTextResource;')
    expect(source).not.toContain('hidden: $MebacoReadonlyTextResource;')
  })

  it('rejects App Import references in Common Function Code and tag events', () => {
    const commonFunction = node(5, inlineFunction('readShared'))
    const commonTag = node(9, { kind: 'tag', tagName: 'button', comment: '', styles: [], attributes: [] })
    const appFunction = node(20, inlineFunction('readLocal'))
    const root = node(1, { kind: 'project' }, [
      node(2, { kind: 'common' }, [
        node(3, { kind: 'declares' }, [
          node(4, { kind: 'functions' }, [commonFunction]),
          node(6, { kind: 'components' }, [
            node(7, { kind: 'component', id: 'Shared', componentId: 'shared' }, [node(8, { kind: 'elements' }, [commonTag])]),
          ]),
        ]),
        node(10, { kind: 'resources' }, [node(11, {
          kind: 'text-resource', id: 'settings', resourceId: 'settings-id', access: 'read',
        })]),
        node(12, { kind: 'assets' }, [node(13, {
          kind: 'asset', id: 'logo', assetId: 'logo-id', type: 'file', content: null,
        })]),
      ]),
      node(15, { kind: 'app', id: 'app', appId: 'app-id' }, [
        node(16, { kind: 'imports' }, [
          node(17, { kind: 'resource-imports', resourceIds: ['settings-id'] }),
          node(18, { kind: 'asset-imports', assetIds: ['logo-id'] }),
        ]),
        node(19, { kind: 'functions' }, [appFunction]),
      ]),
    ])

    const input = 'script.ts'
    const source = 'await $resource.settings.read()\nawait $asset.logo.readText()'
    const diagnostics = (nodeId: number, mode: 'code' | 'action', eventType?: string) => {
      const injectionSource = MebacoInjectionSource.createForNode(root, nodeId, mode, false, eventType)
      const script = MonacoInjection.wrapForAnalysis(source, mode, { injectionSource, allowAwait: true })
      const options = { target: ts.ScriptTarget.ESNext, types: [], strict: true }
      const host = ts.createCompilerHost(options)
      const getSourceFile = host.getSourceFile.bind(host)
      host.getSourceFile = (path, ...args) => path === input
        ? ts.createSourceFile(input, script, options.target, true)
        : getSourceFile(path, ...args)
      const program = ts.createProgram([input], options, host)
      return program.getSemanticDiagnostics(program.getSourceFile(input)).map(({ messageText }) => messageText)
    }

    const unavailable = ["Cannot find name '$resource'.", "Cannot find name '$asset'."]
    expect(diagnostics(commonFunction.id, 'code')).toEqual(unavailable)
    expect(diagnostics(commonTag.id, 'action', 'MouseEvent')).toEqual(unavailable)
    expect(diagnostics(appFunction.id, 'code')).toEqual([])
  })
})
