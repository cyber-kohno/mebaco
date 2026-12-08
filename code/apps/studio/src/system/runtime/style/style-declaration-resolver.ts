import type TreeNode from '@system/model/tree/tree-node'
import type StyleElement from '@system/model/view/style/style'
import type StyleParamElement from '@system/model/view/style/style-param'
import type StyleKeyframesElement from '@system/model/view/style/style-keyframes'
import type TagElement from '@system/model/view/tag'
import StyleParameterCatalog from '@system/model/view/style/style-parameter-catalog'
import StyleArgumentContract from '@system/model/view/style/style-argument-contract'
import StyleValueSupport from '@system/model/view/style/style-value-support'
import FormulaContext from '../formula/formula-context'
import FormulaEvaluator from '../formula/formula-evaluator'
import type ScriptError from '../script/script-error'
import TypeValue from '../type-value'
import VariableFrame from '../variable/variable-frame'
import TypeScript from 'typescript'
import { MebacoInjectionSource } from '@system/model/code-analysis/source'

namespace StyleDeclarationResolver {
  export type DeclarationSource = {
    styleId: string
    path: string[]
    valueType: StyleElement.StyleValue['type']
  }

  export type Declaration = {
    property: string
    value: string
    state: StyleElement.State | null
    source: DeclarationSource
    unresolved?: {
      type: 'formula'
      source: string
      message: string
    }
  }

  export type ErrorType =
    | 'structure'
    | 'condition'
    | 'parameter'
    | 'local'
    | 'formula'
    | 'result-type'
    | 'css-value'

  export type Error = {
    type: ErrorType
    message: string
    styleId: string
    referenceId?: string
    path: string[]
    parameterId?: string
    localId?: string
    localNodeId?: number
    property?: string
    scriptError?: ScriptError.Value
    assertion?: boolean
  }

  export type Result = {
    declarations: Declaration[]
    errors: Error[]
    keyframes?: KeyframesDefinition[]
  }

  export type KeyframesDefinition = {
    name: string
    frames: {
      selectors: number[]
      declarations: { property: string; value: string }[]
    }[]
  }

  export type ResolveOptions = {
    includeUnresolvedDeclarations?: boolean
    deferFormulaArguments?: boolean
    deferRuntimeFormulas?: boolean
    deferAllFormulas?: boolean
    includeAnimations?: boolean
  }

  export type Catalog = {
    resolve: (
      applications: readonly TagElement.StyleApplication[],
      context: FormulaContext.Value,
      options?: ResolveOptions,
    ) => Result
  }

  type StyleRecord = {
    element: StyleElement.Element
    parameters: Map<string, StyleParamElement.Element>
    visibleVariableIds: readonly string[]
    locals: readonly TreeNode.Node[]
    keyframes: ReadonlyMap<string, StyleKeyframesElement.Element>
  }

  type ResolvedValue = {
    ok: true
    value: string | number | boolean | UnresolvedFormula
  } | {
    ok: false
    error: Error
  }

  const collectParameters = (
    node: TreeNode.Node,
  ): Map<string, StyleParamElement.Element> => {
    const paramsNode = node.children.find((child) => child.element.kind === 'style-params')
    const parameters = new Map<string, StyleParamElement.Element>()
    paramsNode?.children.forEach((child) => {
      if (child.element.kind === 'style-param') {
        parameters.set(child.element.parameterId, child.element)
      }
    })
    return parameters
  }

  type UnresolvedFormula = {
    readonly unresolvedFormula: true
    readonly source: string
  }

  const unresolvedFormulaErrorPrefix = '__mebaco_unresolved_formula__:'

  const createUnresolvedFormula = (source: string): UnresolvedFormula => new Proxy({
    unresolvedFormula: true as const,
    source,
  }, {
    get: (target, property, receiver) => {
      if (property === Symbol.toPrimitive) {
        return () => {
          throw new Error(`${unresolvedFormulaErrorPrefix}${encodeURIComponent(source)}`)
        }
      }
      return Reflect.get(target, property, receiver)
    },
  })

  const isUnresolvedFormula = (value: unknown): value is UnresolvedFormula => (
    typeof value === 'object'
    && value != null
    && (value as Partial<UnresolvedFormula>).unresolvedFormula === true
  )

  const unresolvedFormulaFromError = (
    error: ScriptError.Value,
  ): UnresolvedFormula | null => {
    if (error.stage !== 'runtime' || !error.message.startsWith(unresolvedFormulaErrorPrefix)) {
      return null
    }
    try {
      return createUnresolvedFormula(decodeURIComponent(
        error.message.slice(unresolvedFormulaErrorPrefix.length),
      ))
    } catch {
      return null
    }
  }

  const runtimeFormulaRoots = new Set([
    '$args', '$asset', '$const', '$event', '$fn', '$launch', '$props', '$resource', '$state',
    '$storage', '$system', '$transition', '$var',
  ])

  const dependsOnRuntimeContext = (source: string): boolean => {
    const sourceFile = TypeScript.createSourceFile(
      'mebaco-style-monitor.ts',
      source,
      TypeScript.ScriptTarget.Latest,
      true,
      TypeScript.ScriptKind.TS,
    )
    let found = false
    const visit = (node: TypeScript.Node) => {
      if (found) return
      if (TypeScript.isIdentifier(node) && runtimeFormulaRoots.has(node.text)) {
        found = true
        return
      }
      TypeScript.forEachChild(node, visit)
    }
    visit(sourceFile)
    return found
  }

  const collectLocals = (
    node: TreeNode.Node,
  ): readonly TreeNode.Node[] => node.children
    .find((child) => child.element.kind === 'style-locals')
    ?.children.filter((child) => child.element.kind === 'variable') ?? []

  const collectKeyframes = (
    node: TreeNode.Node,
  ): ReadonlyMap<string, StyleKeyframesElement.Element> => new Map(
    (node.children.find((child) => child.element.kind === 'style-locals')
      ?.children ?? [])
      .flatMap((child): [string, StyleKeyframesElement.Element][] => (
        child.element.kind === 'style-keyframes'
          ? [[child.element.keyframesId, child.element]]
          : []
      )),
  )

  const hashText = (value: string): string => {
    let hash = 2166136261
    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index)
      hash = Math.imul(hash, 16777619)
    }
    return (hash >>> 0).toString(36)
  }

  const matchesType = (
    value: unknown,
    valueType: StyleParamElement.ValueType,
  ): value is string | number | boolean => (
    typeof value === (valueType === 'color' ? 'string' : valueType)
  )

  const createFormulaContext = (
    context: FormulaContext.Value,
    parameters: Readonly<Record<string, unknown>>,
    visibleVariableIds: readonly string[],
  ): FormulaContext.Value => FormulaContext.create({
    ...context,
    $param: { ...parameters },
    $local: {},
    $var: new Proxy(
      Object.fromEntries(visibleVariableIds
        .filter((id) => id in context.$var)
        .map((id) => [id, context.$var[id]])),
      {
        get: (target, property, receiver) => {
          if (typeof property === 'string' && !Object.prototype.hasOwnProperty.call(target, property)) {
            throw new ReferenceError(`Variable '${property}' is not in scope for this Style.`)
          }
          return Reflect.get(target, property, receiver)
        },
      },
    ),
  })

  const resolveLocals = (
    localNodes: readonly TreeNode.Node[],
    context: FormulaContext.Value,
    projectNode: TreeNode.Node,
    styleId: string,
    styleName: string,
    path: readonly string[],
    deferRuntimeFormulas: boolean,
    deferAllFormulas: boolean,
  ): { context: FormulaContext.Value; errors: Error[] } => {
    const frame = VariableFrame.create({})
    const localContext = FormulaContext.create({ ...context, $local: frame.values })
    const errors: Error[] = []

    for (const node of localNodes) {
      if (node.element.kind !== 'variable') continue
      const local = node.element
      if (
        deferAllFormulas
        || (deferRuntimeFormulas && dependsOnRuntimeContext(local.source))
      ) {
        frame.declare(local.id, 'const', createUnresolvedFormula(local.source))
        continue
      }
      const evaluated = FormulaEvaluator.evaluateExpression(local.source, localContext)
      if (!evaluated.ok) {
        errors.push({
          type: 'local',
          message: `Failed to evaluate local '${local.id}' in style '${styleName}'.`,
          styleId,
          localId: local.id,
          localNodeId: node.id,
          path: [...path],
          scriptError: evaluated.error,
        })
        break
      }
      if (
        local.typeSetting.type === 'explicit'
        && !(local.typeSetting.nullable && evaluated.value === null)
        && !TypeValue.isCompatible(local.typeSetting.valueType, evaluated.value, projectNode)
      ) {
        errors.push({
          type: 'result-type',
          message: `Local '${local.id}' in style '${styleName}' does not match its explicit type.`,
          styleId,
          localId: local.id,
          localNodeId: node.id,
          path: [...path],
        })
        break
      }
      try {
        frame.declare(local.id, 'const', evaluated.value)
      } catch (error) {
        errors.push({
          type: 'local',
          message: `Failed to declare local '${local.id}' in style '${styleName}'.`,
          styleId,
          localId: local.id,
          localNodeId: node.id,
          path: [...path],
          scriptError: {
            stage: 'runtime',
            message: error instanceof Error ? error.message : String(error),
          },
        })
        break
      }
    }

    return { context: localContext, errors }
  }

  const evaluateCondition = (
    condition: StyleElement.FormulaSource | undefined,
    context: FormulaContext.Value,
    styleId: string,
    styleName: string,
    referenceId: string,
    path: readonly string[],
    deferFormula = false,
  ): { apply: boolean; error?: Error } => {
    if (condition == null) return { apply: true }
    if (deferFormula) return { apply: true }

    const result = FormulaEvaluator.evaluateExpression(condition.source, context)
    if (!result.ok) {
      return {
        apply: false,
        error: {
          type: 'condition',
          message: `Failed to evaluate the condition for style '${styleName}'.`,
          styleId,
          referenceId,
          path: [...path],
          scriptError: result.error,
        },
      }
    }
    if (typeof result.value !== 'boolean') {
      return {
        apply: false,
        error: {
          type: 'result-type',
          message: `The condition for style '${styleName}' must return boolean.`,
          styleId,
          referenceId,
          path: [...path],
        },
      }
    }
    return { apply: result.value }
  }

  const resolveArgument = (
    argument: StyleElement.Argument | undefined,
    parameter: StyleParameterCatalog.Parameter,
    callerParameters: Readonly<Record<string, unknown>>,
    context: FormulaContext.Value,
    styleId: string,
    styleName: string,
    referenceId: string,
    path: readonly string[],
    deferFormula: boolean,
  ): ResolvedValue => {
    const binding = argument?.binding
    let resolved: unknown

    if (binding == null) {
      return {
        ok: false,
        error: {
          type: 'structure',
          message: `Style '${styleName}' is missing argument '${parameter.id}'.`,
          styleId,
          referenceId,
          path: [...path],
          parameterId: parameter.parameterId,
          assertion: true,
        },
      }
    }
    if (binding.type === 'delegate') {
      resolved = callerParameters[parameter.id]
    } else if (binding.type === 'default') {
      resolved = parameter.defaultValue
    } else if (binding.value.type === 'literal') {
      resolved = binding.value.value
    } else {
      if (deferFormula) {
        return { ok: true, value: createUnresolvedFormula(binding.value.source) }
      }
      const result = FormulaEvaluator.evaluateExpression(binding.value.source, context)
      if (!result.ok) {
        const unresolved = unresolvedFormulaFromError(result.error)
        if (unresolved != null) return { ok: true, value: unresolved }
        return {
          ok: false,
          error: {
            type: 'parameter',
            message: `Failed to evaluate parameter '${parameter.id}' for style '${styleName}'.`,
            styleId,
            referenceId,
            path: [...path],
            parameterId: parameter.parameterId,
            scriptError: result.error,
          },
        }
      }
      resolved = result.value
    }

    if (!isUnresolvedFormula(resolved) && !matchesType(resolved, parameter.valueType)) {
      return {
        ok: false,
        error: {
          type: 'result-type',
          message: `Parameter '${parameter.id}' for style '${styleName}' must resolve to ${parameter.valueType}.`,
          styleId,
          referenceId,
          path: [...path],
          parameterId: parameter.parameterId,
        },
      }
    }

    return { ok: true, value: resolved }
  }

  export const createCatalog = (
    rootNode: TreeNode.Node,
  ): Catalog => {
    const records = new Map<string, StyleRecord>()
    const collect = (node: TreeNode.Node) => {
      if (node.element.kind === 'style' && !records.has(node.element.styleId)) {
        records.set(node.element.styleId, {
          element: node.element,
          parameters: collectParameters(node),
          visibleVariableIds: MebacoInjectionSource.collectVisibleVariableIds(rootNode, node.id),
          locals: collectLocals(node),
          keyframes: collectKeyframes(node),
        })
      }
      node.children.forEach(collect)
    }
    collect(rootNode)

    const parameterCatalog = StyleParameterCatalog.createCatalog(rootNode)

    const resolveStyle = (
      styleId: string,
      parameters: Readonly<Record<string, unknown>>,
      globalContext: FormulaContext.Value,
      path: readonly string[],
      options: ResolveOptions,
    ): Result => {
      const nextPath = [...path, styleId]
      const nextPathNames = nextPath.map((id) => records.get(id)?.element.id ?? id)
      const record = records.get(styleId)
      if (record == null) {
        return {
          declarations: [],
          errors: [{
            type: 'structure',
            message: `Style '${styleId}' was not found.`,
            styleId,
            path: nextPathNames,
            assertion: true,
          }],
        }
      }
      if (path.includes(styleId)) {
        return {
          declarations: [],
          errors: [{
            type: 'structure',
            message: `Style inheritance cycle: ${nextPathNames.join(' -> ')}.`,
            styleId,
            path: nextPathNames,
            assertion: true,
          }],
        }
      }

      const parameterContext = createFormulaContext(
        globalContext,
        parameters,
        record.visibleVariableIds,
      )
      const declarations: Declaration[] = []
      const errors: Error[] = []
      const keyframes: KeyframesDefinition[] = []
      const localsResult = resolveLocals(
        record.locals,
        parameterContext,
        rootNode,
        styleId,
        record.element.id,
        nextPathNames,
        options.deferRuntimeFormulas === true,
        options.deferAllFormulas === true,
      )
      errors.push(...localsResult.errors)
      if (localsResult.errors.length > 0) return { declarations, errors, keyframes }
      const context = localsResult.context

      record.element.bases.forEach((base) => {
        const resolution = parameterCatalog.resolve(base.styleId, nextPath)
        if (resolution.issues.length > 0) {
          resolution.issues.forEach((issue) => {
            errors.push({
              type: 'structure',
              message: issue.message,
              styleId: base.styleId,
              referenceId: base.referenceId,
              path: issue.path,
              assertion: true,
            })
          })
          return
        }
        const invariantError = StyleArgumentContract.getInvariantError(
          base.arguments,
          resolution.parameters,
          'inheritance',
        )
        if (invariantError != null) {
          errors.push({
            type: 'structure',
            message: `Style inheritance has invalid arguments for '${records.get(base.styleId)?.element.id ?? base.styleId}': ${invariantError}`,
            styleId: base.styleId,
            referenceId: base.referenceId,
            path: nextPathNames,
            assertion: true,
          })
          return
        }

        const condition = evaluateCondition(
          base.condition,
          context,
          base.styleId,
          records.get(base.styleId)?.element.id ?? base.styleId,
          base.referenceId,
          nextPathNames,
          options.deferAllFormulas === true,
        )
        if (condition.error != null) errors.push(condition.error)
        if (!condition.apply) return

        const baseParameters: Record<string, unknown> = {}
        let isValid = true
        resolution.parameters.forEach((parameter) => {
          const argument = base.arguments.find((candidate) => (
            candidate.parameterId === parameter.parameterId
          ))
          const result = resolveArgument(
            argument,
            parameter,
            parameters,
            context,
            base.styleId,
            records.get(base.styleId)?.element.id ?? base.styleId,
            base.referenceId,
            nextPathNames,
            options.deferAllFormulas === true,
          )
          if (!result.ok) {
            errors.push(result.error)
            isValid = false
            return
          }
          baseParameters[parameter.id] = result.value
        })
        if (!isValid) return

        const baseResult = resolveStyle(
          base.styleId,
          baseParameters,
          globalContext,
          nextPath,
          options,
        )
        declarations.push(...baseResult.declarations)
        errors.push(...baseResult.errors)
        keyframes.push(...(baseResult.keyframes ?? []))
      })

      record.element.rules.forEach((rule) => {
        const evaluateDeclaration = (
          declaration: StyleElement.DeclarationRule,
          state: StyleElement.State | null,
        ) => {
          const appendDeclaration = (
            value: string,
            unresolved?: Declaration['unresolved'],
          ) => {
            if (
              unresolved == null
              && StyleValueSupport.check(declaration.property, value) === 'unsupported'
            ) {
              errors.push({
                type: 'css-value',
                message: `'${value}' is not supported for '${declaration.property}' in style '${record.element.id}'.`,
                styleId,
                path: nextPathNames,
                property: declaration.property,
              })
              return
            }
            declarations.push({
              property: declaration.property,
              value,
              state,
              unresolved,
              source: {
                styleId,
                path: [...nextPathNames],
                valueType: declaration.value.type,
              },
            })
          }

          if (declaration.value.type === 'literal') {
            appendDeclaration(declaration.value.value)
            return
          }

          if (
            options.deferAllFormulas === true
            || (
              options.deferRuntimeFormulas === true
              && dependsOnRuntimeContext(declaration.value.source)
            )
          ) {
            appendDeclaration(declaration.value.source, {
              type: 'formula',
              source: declaration.value.source,
              message: 'Value depends on runtime context.',
            })
            return
          }

          const result = FormulaEvaluator.evaluateExpression(declaration.value.source, context)
          if (!result.ok) {
            const unresolved = unresolvedFormulaFromError(result.error)
            if (unresolved != null && options.includeUnresolvedDeclarations === true) {
              appendDeclaration(unresolved.source, {
                type: 'formula',
                source: unresolved.source,
                message: 'Value depends on a runtime formula argument.',
              })
              return
            }
            const error = {
              type: 'formula',
              message: `Failed to evaluate '${declaration.property}' in style '${record.element.id}'.`,
              styleId,
              path: nextPathNames,
              property: declaration.property,
              scriptError: result.error,
            } satisfies Error
            errors.push(error)
            if (options.includeUnresolvedDeclarations === true) {
              appendDeclaration(declaration.value.source, {
                type: 'formula',
                source: declaration.value.source,
                message: error.message,
              })
            }
            return
          }
          if (isUnresolvedFormula(result.value)) {
            if (options.includeUnresolvedDeclarations === true) {
              appendDeclaration(result.value.source, {
                type: 'formula',
                source: result.value.source,
                message: 'Value depends on a runtime formula argument.',
              })
            }
            return
          }
          if (typeof result.value !== 'string') {
            const error = {
              type: 'result-type',
              message: `'${declaration.property}' in style '${record.element.id}' must return string.`,
              styleId,
              path: nextPathNames,
              property: declaration.property,
            } satisfies Error
            errors.push(error)
            if (options.includeUnresolvedDeclarations === true) {
              appendDeclaration(declaration.value.source, {
                type: 'formula',
                source: declaration.value.source,
                message: error.message,
              })
            }
            return
          }
          appendDeclaration(result.value)
        }

        if (rule.type === 'declaration') {
          evaluateDeclaration(rule, null)
        } else {
          rule.declarations.forEach((declaration) => {
            evaluateDeclaration(declaration, rule.state)
          })
        }
      })

      const evaluateAnimationValue = (
        value: StyleElement.StyleValue,
        property: string,
      ): string | null => {
        if (value.type === 'literal') return value.value
        const result = FormulaEvaluator.evaluateExpression(value.source, context)
        if (!result.ok) {
          errors.push({
            type: 'formula',
            message: `Failed to evaluate '${property}' in style '${record.element.id}'.`,
            styleId,
            path: nextPathNames,
            property,
            scriptError: result.error,
          })
          return null
        }
        if (isUnresolvedFormula(result.value)) return null
        if (typeof result.value !== 'string') {
          errors.push({
            type: 'result-type',
            message: `'${property}' in style '${record.element.id}' must return string.`,
            styleId,
            path: nextPathNames,
            property,
          })
          return null
        }
        return result.value
      }

      const appendAnimationDeclaration = (
        property: string,
        value: string,
        state: StyleElement.State | null,
        valueType: StyleElement.StyleValue['type'] = 'literal',
      ) => declarations.push({
        property,
        value,
        state,
        source: { styleId, path: [...nextPathNames], valueType },
      })

      ;(options.includeAnimations === false ? [] : record.element.animations ?? []).forEach((rule) => {
        const state = rule.state ?? null
        if (rule.mode === 'none') {
          appendAnimationDeclaration('animation-name', 'none', state)
          return
        }

        const compiled = rule.items.map((item) => {
          const definition = record.keyframes.get(item.keyframesId)
          if (definition == null) {
            errors.push({
              type: 'structure',
              message: `Keyframes '${item.keyframesId}' was not found in style '${record.element.id}'.`,
              styleId,
              referenceId: item.referenceId,
              path: nextPathNames,
              assertion: true,
            })
            return null
          }

          let frameIsValid = true
          const frames = definition.frames.map((frame) => ({
            selectors: frame.selectors.map((selector) => selector.value),
            declarations: frame.declarations.flatMap((declaration) => {
              const resolved = evaluateAnimationValue(declaration.value, declaration.property)
              if (resolved == null) {
                frameIsValid = false
                return []
              }
              if (StyleValueSupport.check(declaration.property, resolved) === 'unsupported') {
                errors.push({
                  type: 'css-value',
                  message: `'${resolved}' is not supported for '${declaration.property}' in Keyframes '${definition.id}'.`,
                  styleId,
                  path: nextPathNames,
                  property: declaration.property,
                })
                frameIsValid = false
                return []
              }
              return [{ property: declaration.property, value: resolved }]
            }),
          }))
          if (!frameIsValid) return null

          const canonical = JSON.stringify(frames)
          const safeId = definition.keyframesId.replace(/[^a-zA-Z0-9_-]/g, '')
          const name = `mbc-kf-${safeId}-${hashText(canonical)}`
          if (!keyframes.some((candidate) => candidate.name === name)) {
            keyframes.push({ name, frames })
          }

          const valueEntries = [
            ['animation-duration', item.duration],
            ['animation-timing-function', item.timingFunction],
            ['animation-delay', item.delay],
            ['animation-iteration-count', item.iterationCount],
            ['animation-direction', item.direction],
            ['animation-fill-mode', item.fillMode],
            ['animation-play-state', item.playState],
            ['animation-composition', item.composition],
            ['animation-timeline', item.timeline],
            ['animation-range-start', item.rangeStart],
            ['animation-range-end', item.rangeEnd],
          ] as const
          const values = valueEntries.map(([property, value]) => ({
            property,
            value: evaluateAnimationValue(value, property),
            valueType: value.type,
          }))
          return values.some((entry) => entry.value == null) ? null : { name, values }
        })
        if (compiled.some((item) => item == null)) return

        appendAnimationDeclaration(
          'animation-name',
          compiled.map((item) => item!.name).join(', '),
          state,
        )
        const properties = compiled[0]?.values.map((entry) => entry.property) ?? []
        properties.forEach((property) => {
          const entries = compiled.map((item) => (
            item!.values.find((entry) => entry.property === property)!
          ))
          appendAnimationDeclaration(
            property,
            entries.map((entry) => entry.value!).join(', '),
            state,
            entries.some((entry) => entry.valueType === 'formula') ? 'formula' : 'literal',
          )
        })
      })

      return { declarations, errors, keyframes }
    }

    const resolve = (
      applications: readonly TagElement.StyleApplication[],
      globalContext: FormulaContext.Value,
      options: ResolveOptions = {},
    ): Result => {
      const declarations: Declaration[] = []
      const errors: Error[] = []
      const keyframes: KeyframesDefinition[] = []

      applications.forEach((application) => {
        const resolution = parameterCatalog.resolve(application.styleId)
        if (resolution.issues.length > 0) {
          resolution.issues.forEach((issue) => {
            errors.push({
              type: 'structure',
              message: issue.message,
              styleId: application.styleId,
              referenceId: application.referenceId,
              path: issue.path,
              assertion: true,
            })
          })
          return
        }
        const invariantError = StyleArgumentContract.getInvariantError(
          application.arguments,
          resolution.parameters,
          'application',
        )
        if (invariantError != null) {
          errors.push({
            type: 'structure',
            message: `Style application has invalid arguments for '${records.get(application.styleId)?.element.id ?? application.styleId}': ${invariantError}`,
            styleId: application.styleId,
            referenceId: application.referenceId,
            path: [],
            assertion: true,
          })
          return
        }

        const condition = evaluateCondition(
          application.condition,
          globalContext,
          application.styleId,
          records.get(application.styleId)?.element.id ?? application.styleId,
          application.referenceId,
          [],
          options.deferAllFormulas === true,
        )
        if (condition.error != null) errors.push(condition.error)
        if (!condition.apply) return

        const parameters: Record<string, unknown> = {}
        let isValid = true
        resolution.parameters.forEach((parameter) => {
          const argument = application.arguments.find((candidate) => (
            candidate.parameterId === parameter.parameterId
          )) as StyleElement.Argument | undefined
          const result = resolveArgument(
            argument,
            parameter,
            globalContext.$param,
            globalContext,
            application.styleId,
            records.get(application.styleId)?.element.id ?? application.styleId,
            application.referenceId,
            [],
            options.deferAllFormulas === true || options.deferFormulaArguments === true,
          )
          if (!result.ok) {
            errors.push(result.error)
            isValid = false
            return
          }
          parameters[parameter.id] = result.value
        })
        if (!isValid) return

        const result = resolveStyle(
          application.styleId,
          parameters,
          globalContext,
          [],
          options,
        )
        declarations.push(...result.declarations)
        errors.push(...result.errors)
        keyframes.push(...(result.keyframes ?? []))
      })

      return {
        declarations,
        errors,
        keyframes: keyframes.filter((item, index) => (
          keyframes.findIndex((candidate) => candidate.name === item.name) === index
        )),
      }
    }

    return { resolve }
  }

  export const formatError = (
    error: Error,
  ): string => {
    const location = error.path.length === 0 ? error.styleId : error.path.join(' -> ')
    const script = error.scriptError == null
      ? ''
      : ` ${error.scriptError.stage === 'compile' ? 'TypeScript' : 'Runtime'}: ${error.scriptError.message}`
    return `${error.message} [${location}]${script}`
  }
}

export default StyleDeclarationResolver
