import type MebacoElement from '@system/model/element/element'
import type StyleParameterCatalog from '@system/model/view/style/style-parameter-catalog'
import type StyleElement from '@system/model/view/style/style'
import StylePropertyName from '@system/model/view/style/style-property-name'
import StylePropertyCatalog from '@system/model/view/style/style-property-catalog'
import StyleValueSupport from '@system/model/view/style/style-value-support'
import ValueSource from '@system/model/value/value-source'
import TypeExpression from '@system/model/type-system/type-expression'
import ObjectShape from '@system/model/type-system/object/object-shape'
import UnionDefinition from '@system/model/type-system/union/union-definition'
import SignatureDefinition from '@system/model/type-system/signature/signature-definition'
import type ComponentReference from '@system/model/component/component-reference'
import SwitchValueType from '@system/model/directive/switch-value-type'
import ValueTypeDefinition from '@system/model/type-system/value-type-definition'
import StyleArgumentContract from '@system/model/view/style/style-argument-contract'
import StyleParameterValue from '@system/model/view/style/style-parameter-value'
import AppId from '@system/model/app/app-id'
import CodeMemberIdentifier from '@system/model/code-analysis/code-member-identifier'
import ResolvableValue from '@system/model/value/resolvable-value'
import type StyleReferencePreview from '@system/runtime/style/style-reference-preview'
import type HtmlTag from '@system/model/element/html-tag'
import TagAttributeCatalog from '@system/model/view/tag-attribute-catalog'

namespace ElementEditSchema {
  export type TextCharset =
    | 'identifier'
    | 'strictKebabIdentifier'
    | 'pascalIdentifier'
    | 'jsIdentifier'
    | 'constantIdentifier'
    | 'any'

  export type FieldVisibility = {
    key: string
    value: string
  }

  export type FieldBase = {
    tab?: string
    visibleWhen?: FieldVisibility
    visibleWhenAll?: readonly FieldVisibility[]
    visibleWhenValid?: string
    readOnly?: boolean
    readOnlyOnUpdate?: boolean
    width?: 'id' | 'tagName' | 'mode' | 'valueType' | 'arrayDepth' | 'literalUnion'
  }

  export class ReadOnlyFieldMutationError extends Error {
    readonly fieldKey: string
    readonly fieldLabel: string

    constructor(field: Field) {
      super(`Read-only field changed during update: ${field.label} (${field.key}).`)
      this.name = 'ReadOnlyFieldMutationError'
      this.fieldKey = field.key
      this.fieldLabel = field.label
    }
  }

  export type TextField = {
    type: 'text'
    key: string
    label: string
    defaultValue?: string
    required?: boolean
    charset?: TextCharset
    minLength?: number
    maxLength?: number
    reservedNames?: readonly string[]
    differentFromKeys?: readonly string[]
    differentFromWhen?: FieldVisibility
    suggestions?: readonly SelectOption[]
  } & FieldBase

  export type SelectOption = {
    value: string
    label?: string
    disabled?: boolean
    disabledReason?: string
    category?: string
    detail?: string
    title?: string
    preview?: string
  }

  export type SelectField = {
    type: 'select'
    key: string
    label: string
    defaultValue?: string
    required?: boolean
    allowEmptyOption?: boolean
    options: readonly SelectOption[]
    reservedValues?: readonly string[]
    disabledWhileAssetContent?: string
    clearWhenChanged?: readonly string[]
    onValueChange?: (
      previousValue: string,
      nextValue: string,
      values: Record<string, string>,
    ) => void
  } & FieldBase

  export type NumberField = {
    type: 'number'
    key: string
    label: string
    defaultValue?: string
    required?: boolean
    integer?: boolean
    min?: number
    max?: number
    reservedValues?: readonly number[]
  } & FieldBase

  export type CheckboxField = {
    type: 'checkbox'
    key: string
    label: string
    defaultValue?: 'true' | 'false'
    enabledWhenValid?: string
  } & FieldBase

  export type HeadingField = {
    type: 'heading'
    key: string
    label: string
    defaultValue?: never
  } & FieldBase

  export type DescriptionField = {
    type: 'description'
    key: string
    label: string
    defaultValue?: never
  } & FieldBase

  export type LiteralField = {
    type: 'literal'
    key: string
    label: string
    defaultValue?: string
    valueTypeKey: string
    enabledWhen: FieldVisibility
  } & FieldBase

  export type FormulaField = {
    type: 'formula'
    key: string
    label: string
    defaultValue?: string
    required?: boolean
    maxLength?: number
    expectedType?: 'string' | 'number' | 'boolean' | 'array'
    getExpectedTypeText?: (values: Readonly<Record<string, string>>) => string | undefined
    allowAwaitInAsyncFunction?: boolean
    getInjectionSource?: (
      baseSource: string | undefined,
      values: Readonly<Record<string, string>>,
    ) => string | undefined
    getAllowAwait?: (
      values: Readonly<Record<string, string>>,
    ) => boolean
  } & FieldBase

  export type LiteralOption = {
    value: string
    label?: string
  }

  export type ScriptField = {
    type: 'script'
    key: string
    label: string
    defaultValue?: string
    required?: boolean
    maxLength?: number
    allowAwaitInAsyncFunction?: boolean
    allowAwait?: boolean
    fillAvailable?: boolean
  } & FieldBase

  export type EffectDependenciesField = {
    type: 'effectDependencies'
    key: string
    label: string
    defaultValue?: string
  } & FieldBase

  export type ValueSourceField = {
    type: 'valueSource'
    key: string
    label: string
    defaultValue?: string
    literalOnly?: boolean
    getLiteralOptions?: (values: Readonly<Record<string, string>>) => readonly LiteralOption[]
    maxFormulaLength?: number
    valueTypeKey?: string
    arrayDepthKey?: string
    valueTypeDefinitionKey?: string
    getExpectedTypeText?: (values: Readonly<Record<string, string>>) => string | undefined
    getTypeDefaultLabel?: (values: Readonly<Record<string, string>>) => string | undefined
  } & FieldBase

  export type ValueTypeField = {
    type: 'valueType'
    key: string
    label: string
    defaultValue?: string
    required?: boolean
    objectOptions: readonly SelectOption[]
    namedTypeOptions: readonly SelectOption[]
    allowSignature?: boolean
    resetWhenChanged?: readonly string[]
  } & FieldBase

  export type StylePropsField = {
    type: 'styleProps'
    key: string
    label: string
    defaultValue?: string
  } & FieldBase

  export type StyleKeyframesField = {
    type: 'styleKeyframes'
    key: string
    label: string
    defaultValue?: string
  } & FieldBase

  export type StyleAnimationsField = {
    type: 'styleAnimations'
    key: string
    label: string
    defaultValue?: string
    options: readonly SelectOption[]
  } & FieldBase

  export type StyleApplicationsField = {
    type: 'styleApplications'
    key: string
    label: string
    defaultValue?: string
    options: readonly SelectOption[]
    getResolution?: (styleId: string) => StyleParameterCatalog.Result
    getPreview?: StyleReferencePreview.Resolver
  } & FieldBase

  export type StyleBasesField = {
    type: 'styleBases'
    key: string
    label: string
    defaultValue?: string
    options: readonly SelectOption[]
    getResolution?: (styleId: string) => StyleParameterCatalog.Result
    getPreview?: StyleReferencePreview.Resolver
    ownerParameters?: readonly StyleParameterCatalog.Parameter[]
  } & FieldBase

  export type StyleMonitorField = {
    type: 'styleMonitor'
    key: string
    label: string
    defaultValue?: string
    idKey: string
    rulesKey: string
    animationsKey: string
    basesKey: string
  } & FieldBase

  export type TagStyleMonitorField = {
    type: 'tagStyleMonitor'
    key: string
    label: string
    defaultValue?: string
    stylesKey: string
  } & FieldBase

  export type TagAttributesField = {
    type: 'tagAttributes'
    key: string
    label: string
    defaultValue?: string
    tagNameKey: string
  } & FieldBase

  export type TextSourceField = {
    type: 'textSource'
    key: string
    label: string
    defaultValue?: string
    maxLiteralLength?: number
    maxFormulaLength?: number
  } & FieldBase

  export type TagRefKeyField = {
    type: 'tagRefKey'
    key: string
    label: string
    defaultValue?: string
  } & FieldBase

  export type TagPartialKeyField = {
    type: 'tagPartialKey'
    key: string
    label: string
    defaultValue?: string
  } & FieldBase

  export type ObjectShapeField = {
    type: 'objectShape'
    key: string
    label: string
    defaultValue?: string
    idKey: string
    objectOptions: readonly ObjectShape.ObjectOption[]
    namedTypeOptions: readonly SelectOption[]
  } & FieldBase

  export type UnionDefinitionField = {
    type: 'unionDefinition'
    key: string
    label: string
    defaultValue?: string
    objectOptions: readonly ObjectShape.ObjectOption[]
  } & FieldBase

  export type SignatureDefinitionField = {
    type: 'signatureDefinition'
    key: string
    label: string
    defaultValue?: string
    idKey: string
    objectOptions: readonly ObjectShape.ObjectOption[]
    namedTypeOptions: readonly SelectOption[]
  } & FieldBase

  export type ComponentBindingsField = {
    type: 'componentBindings'
    key: string
    label: string
    defaultValue?: string
    required?: boolean
    componentIdKey: string
    components: readonly ComponentReference.Option[]
  } & FieldBase

  export type SwitchValueTypeField = {
    type: 'switchValueType'
    key: string
    label: string
    defaultValue?: string
    literalUnionOptions: readonly SwitchValueType.LiteralUnionOption[]
    caseValueType?: SwitchValueType.PrimitiveName
    caseValues?: readonly SwitchValueType.Literal[]
  } & FieldBase

  export type TransitionImportsField = {
    type: 'transitionImports'
    key: string
    label: string
    defaultValue?: string
    options: readonly SelectOption[]
  } & FieldBase

  export type DebugLogOverridesField = {
    type: 'debugLogOverrides'
    key: string
    label: string
    defaultValue?: string
  } & FieldBase

  export type ResourceImportsField = {
    type: 'resourceImports'
    key: string
    label: string
    defaultValue?: string
    options: readonly SelectOption[]
    itemLabel?: 'Asset'
  } & FieldBase

  export type AssetContentField = {
    type: 'assetContent'
    key: string
    label: string
    defaultValue?: string
    typeKey: string
  } & FieldBase

  export type BundleDefinitionField = {
    type: 'bundleDefinition'
    key: string
    label: string
    defaultValue?: string
    options: readonly SelectOption[]
  } & FieldBase

  export type ResourceBindingResource = {
    resourceId: string
    label: string
    kindLabel: string
  }

  export type ResourceBindingsField = {
    type: 'resourceBindings'
    key: string
    label: string
    defaultValue?: string
    resources: readonly ResourceBindingResource[]
  } & FieldBase

  export type StorageImportsField = Omit<ResourceImportsField, 'type'> & {
    type: 'storageImports'
  }

  export type DebugLaunchShortcutApp = {
    appId: string
    label: string
    hasLaunchArguments: boolean
    launchers: readonly SelectOption[]
  }

  export type DebugLaunchShortcutsField = {
    type: 'debugLaunchShortcuts'
    key: string
    label: string
    defaultValue?: string
    apps: readonly DebugLaunchShortcutApp[]
  } & FieldBase

  export type CodeField = {
    type: 'code'
    key: string
    label: string
    defaultValue?: string
    required?: boolean
    maxLength?: number
    getExpectedTypeText: (values: Readonly<Record<string, string>>) => string | undefined
    getFunctionParameters: (
      values: Readonly<Record<string, string>>,
    ) => readonly { name: string; typeText: string }[]
    getAllowAwait: (values: Readonly<Record<string, string>>) => boolean
  } & FieldBase

  export type Field =
    | TextField
    | SelectField
    | NumberField
    | CheckboxField
    | HeadingField
    | DescriptionField
    | LiteralField
    | FormulaField
    | ScriptField
    | EffectDependenciesField
    | CodeField
    | ValueSourceField
    | ValueTypeField
    | StylePropsField
    | StyleAnimationsField
    | StyleKeyframesField
    | StyleApplicationsField
    | StyleBasesField
    | TransitionImportsField
    | ResourceImportsField
    | AssetContentField
    | StorageImportsField
    | BundleDefinitionField
    | ResourceBindingsField
    | DebugLaunchShortcutsField
    | DebugLogOverridesField
    | StyleMonitorField
    | TagStyleMonitorField
    | TagAttributesField
    | TextSourceField
    | TagRefKeyField
    | TagPartialKeyField
    | ObjectShapeField
    | UnionDefinitionField
    | SignatureDefinitionField
    | ComponentBindingsField
    | SwitchValueTypeField

  export type Tab = {
    id: string
    label: string
  }

  export type Schema<TElement extends MebacoElement.Element> = {
    createTitle: string
    updateTitle: string
    tabs?: readonly Tab[]
    fields: readonly Field[]
    createPreview?(): TElement
    getInitialValues(element: TElement): Record<string, string>
    create(values: Record<string, string>): TElement
    afterCreate?(element: TElement, nodeId: number): void | Promise<void>
    update(element: TElement, values: Record<string, string>): TElement
  }

  export const validateText = (
    field: TextField,
    value: string,
    values: Readonly<Record<string, string>> = {},
  ): string | null => {
    if (field.required === true && value.length === 0) return 'Required.'
    if (field.minLength != null && value.length < field.minLength) {
      return `Must be at least ${field.minLength} characters.`
    }
    if (field.maxLength != null && value.length > field.maxLength) {
      return `Must be ${field.maxLength} characters or fewer.`
    }
    if (field.charset === 'identifier' && value.length > 0 && !/^[a-z][a-z0-9-]*$/.test(value)) {
      return 'Use lowercase letters, numbers, and hyphens. Start with a letter.'
    }
    if (
      field.charset === 'strictKebabIdentifier'
      && value.length > 0
      && !AppId.isValid(value)
    ) {
      return 'Use lowercase kebab-case. Start each segment with a letter.'
    }
    if (field.charset === 'pascalIdentifier' && value.length > 0 && !/^[A-Z][A-Za-z0-9]*$/.test(value)) {
      return 'Use PascalCase letters and numbers. Start with an uppercase letter.'
    }
    if (field.charset === 'jsIdentifier' && value.length > 0) {
      const identifierError = CodeMemberIdentifier.validate(value)
      if (identifierError != null) return identifierError
    }
    if (
      field.charset === 'constantIdentifier'
      && value.length > 0
      && !/^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/.test(value)
    ) {
      return 'Use UPPER_SNAKE_CASE letters and numbers. Start with an uppercase letter.'
    }
    if (field.reservedNames?.includes(value) === true) {
      return 'Already exists.'
    }
    const shouldCompareRelatedValues = field.differentFromWhen == null
      || values[field.differentFromWhen.key] === field.differentFromWhen.value
    if (
      shouldCompareRelatedValues
      && field.differentFromKeys?.some((key) => values[key] === value) === true
    ) {
      return 'Must use a different name.'
    }

    return null
  }

  export const validateSelect = (field: SelectField, value: string): string | null => {
    if (field.required === true && value.length === 0) return 'Required.'
    const selectedOption = field.options.find((option) => option.value === value)
    if (value.length > 0 && selectedOption == null) {
      return 'Select a valid option.'
    }
    if (selectedOption?.disabled === true) {
      return selectedOption.disabledReason ?? 'This option is unavailable.'
    }
    if (field.reservedValues?.includes(value) === true) return 'Already exists.'

    return null
  }

  export const validateNumber = (field: NumberField, value: string): string | null => {
    if (field.required === true && value.length === 0) return 'Required.'
    if (value.length === 0) return null

    const numberValue = Number(value)
    if (!Number.isFinite(numberValue)) return 'Enter a valid number.'
    if (field.integer === true && !Number.isInteger(numberValue)) return 'Enter a whole number.'
    if (field.min != null && numberValue < field.min) return `Must be ${field.min} or greater.`
    if (field.max != null && numberValue > field.max) return `Must be ${field.max} or fewer.`
    if (field.reservedValues?.some((reserved) => reserved === numberValue) === true) {
      return 'Already exists.'
    }
    return null
  }

  export const validateLiteral = (
    field: LiteralField,
    value: string,
    values: Readonly<Record<string, string>>,
  ): string | null => {
    if (values[field.enabledWhen.key] !== field.enabledWhen.value) return null

    switch (values[field.valueTypeKey]) {
      case 'string':
        return null
      case 'color':
        return StyleParameterValue.validateColor(value)
      case 'number':
        return value.length > 0 && Number.isFinite(Number(value))
          ? null
          : 'Enter a valid number.'
      case 'boolean':
        return value === 'true' || value === 'false'
          ? null
          : 'Select true or false.'
      default:
        return 'Select a valid value type.'
    }
  }

  export const validateFormula = (
    field: FormulaField,
    value: string,
    _injectionSource?: string,
  ): string | null => {
    if (field.required === true && value.trim().length === 0) return 'Required.'
    if (field.maxLength != null && value.length > field.maxLength) {
      return `Must be ${field.maxLength} characters or fewer.`
    }
    return null
  }

  export const validateTagRefKey = (
    value: string,
    _injectionSource?: string,
  ): string | null => {
    if (value.length === 0) return null

    try {
      const parsed = JSON.parse(value) as {
        type?: unknown
        value?: unknown
        source?: unknown
      } | null
      if (parsed == null || typeof parsed !== 'object') return 'Select a valid Ref key.'
      if (parsed.type === 'literal') {
        return typeof parsed.value === 'string' && parsed.value.length > 0
          ? null
          : 'Enter a Ref key.'
      }
      if (parsed.type !== 'formula' || typeof parsed.source !== 'string') {
        return 'Select a valid Ref key.'
      }
      if (parsed.source.trim().length === 0) return 'Enter a Ref key formula.'
      return null
    } catch {
      return 'Select a valid Ref key.'
    }
  }

  export const validateTagPartialKey = (
    value: string,
    _injectionSource?: string,
  ): string | null => {
    if (value.length === 0) return null

    try {
      const parsed = JSON.parse(value) as {
        type?: unknown
        value?: unknown
        source?: unknown
      } | null
      if (parsed == null || typeof parsed !== 'object') return 'Select a valid Partial key.'
      if (parsed.type === 'literal') {
        return typeof parsed.value === 'string' && parsed.value.length > 0
          ? null
          : 'Enter a Partial key.'
      }
      if (parsed.type !== 'formula' || typeof parsed.source !== 'string') {
        return 'Select a valid Partial key.'
      }
      if (parsed.source.trim().length === 0) return 'Enter a Partial key formula.'
      return null
    } catch {
      return 'Select a valid Partial key.'
    }
  }

  export const validateScript = (field: ScriptField, value: string): string | null => {
    if (field.required === true && value.length === 0) return 'Required.'
    if (field.maxLength != null && value.length > field.maxLength) {
      return `Must be ${field.maxLength} characters or fewer.`
    }
    return null
  }

  export const validateEffectDependencies = (value: string): string | null => {
    try {
      const parsed: unknown = JSON.parse(value)
      if (!Array.isArray(parsed)) return 'Invalid dependencies.'
      const ids = new Set<string>()
      for (const item of parsed) {
        if (item == null || typeof item !== 'object') return 'Fill all dependencies.'
        const dependency = item as {
          dependencyId?: unknown
          type?: unknown
          source?: unknown
        }
        if (
          typeof dependency.dependencyId !== 'string'
          || dependency.dependencyId.length === 0
          || ids.has(dependency.dependencyId)
          || dependency.type !== 'formula'
          || typeof dependency.source !== 'string'
          || dependency.source.trim().length === 0
        ) return 'Fill all dependencies.'
        ids.add(dependency.dependencyId)
      }
      return null
    } catch {
      return 'Invalid dependencies.'
    }
  }

  export const validateCode = (field: CodeField, value: string): string | null => {
    if (field.required === true && value.length === 0) return 'Required.'
    if (field.maxLength != null && value.length > field.maxLength) {
      return `Must be ${field.maxLength} characters or fewer.`
    }
    return null
  }

  export const validateTextSource = (
    field: TextSourceField,
    value: string,
  ): string | null => {
    const source = ResolvableValue.parseJson(
      value,
      (candidate): candidate is string => typeof candidate === 'string',
    )
    if (source == null) return 'Select a valid text source.'

    if (
      source.type === 'literal'
      && field.maxLiteralLength != null
      && source.value.length > field.maxLiteralLength
    ) return `Must be ${field.maxLiteralLength} characters or fewer.`
    if (
      source.type === 'formula'
      && field.maxFormulaLength != null
      && source.source.length > field.maxFormulaLength
    ) return `Must be ${field.maxFormulaLength} characters or fewer.`
    return null
  }

  export const validateValueSource = (
    field: ValueSourceField,
    value: string,
    values: Readonly<Record<string, string>>,
  ): string | null => {
    const source = ValueSource.parse(value)
    if (source == null) return 'Select a valid initial value.'
    const definition = field.valueTypeDefinitionKey == null
      ? null
      : ValueTypeDefinition.parse(values[field.valueTypeDefinitionKey] ?? '')
    const valueType = definition == null
      ? values[field.valueTypeKey ?? ''] ?? 'string'
      : ValueTypeDefinition.getBaseType(definition)
    const arrayDepth = definition == null
      ? Number(values[field.arrayDepthKey ?? ''] ?? '0')
      : ValueTypeDefinition.getArrayDepth(definition)

    if (source.type === 'literal') {
      if (arrayDepth > 0 || valueType === 'reference') {
        return 'Literal is not available for this value type.'
      }
      const namedLiteralOptions = field.getLiteralOptions?.(values) ?? []
      if (valueType === 'named') {
        if (namedLiteralOptions.length === 0) return 'Literal is not available for this value type.'
        if (!namedLiteralOptions.some((option) => option.value === source.value)) {
          return 'Select one of the allowed literal values.'
        }
      }
      if (valueType === 'number' && (
        source.value.trim().length === 0
        || !Number.isFinite(Number(source.value))
      )) return 'Enter a valid number.'
      if (valueType === 'boolean' && source.value !== 'true' && source.value !== 'false') {
        return 'Select true or false.'
      }
      if (field.literalOnly === true) {
        const { base } = TypeExpression.unwrapArray(definition?.valueType ?? TypeExpression.createPrimitive())
        const literalOptions = namedLiteralOptions.length > 0
          ? namedLiteralOptions
          : base.type === 'string' || base.type === 'number'
            ? (base.literals ?? []).map((value) => ({ value: String(value) }))
            : []
        const hasLiteralConstraint = literalOptions.length > 0
          || ((base.type === 'string' || base.type === 'number') && base.literals != null)
        if (hasLiteralConstraint && !literalOptions.some((option) => option.value === source.value)) {
          return 'Select one of the allowed literal values.'
        }
      }
    }
    if (source.type === 'formula' && field.literalOnly === true) {
      return 'Only literal values are allowed.'
    }
    if (
      source.type === 'formula'
      && source.source.trim().length === 0
    ) return 'Enter a formula.'
    if (
      source.type === 'formula'
      && field.maxFormulaLength != null
      && source.source.length > field.maxFormulaLength
    ) return `Must be ${field.maxFormulaLength} characters or fewer.`

    return null
  }

  export const validateValueType = (
    field: ValueTypeField,
    value: string,
  ): string | null => {
    const definition = ValueTypeDefinition.parse(value)
    if (definition == null) return 'Select a valid Value Type.'
    return TypeExpression.validateProperties(
      [TypeExpression.createProperty('value', definition.valueType)],
      new Set(field.objectOptions.map((option) => option.value)),
      new Set(field.namedTypeOptions.map((option) => option.value)),
    )
  }

  export const validateStyleProps = (value: string): string | null => {
    try {
      const parsed = JSON.parse(value)
      if (!Array.isArray(parsed)) return 'Invalid properties.'

      const hasInvalid = parsed.some((item) => !isStyleRule(item))
      if (hasInvalid) return 'Fill all properties and values.'

      const hasAnimationProperty = parsed.some((item) => {
        const declarations = item.type === 'state' ? item.declarations : [item]
        return declarations.some((declaration: { property: string }) => (
          StylePropertyCatalog.isAnimationProperty(declaration.property)
        ))
      })
      if (hasAnimationProperty) return 'Use the Animations tab for animation properties.'

      const states = parsed
        .filter((item) => item?.type === 'state')
        .map((item) => item.state)
      if (new Set(states).size !== states.length) return 'Style state is duplicated.'

      const defaultDeclarations = parsed.filter((item) => item.type === 'declaration')
      if (StylePropertyName.hasDuplicates(defaultDeclarations)) {
        return 'Style property is duplicated in this state.'
      }

      const hasStateDuplicates = parsed
        .filter((item) => item.type === 'state')
        .some((item) => StylePropertyName.hasDuplicates(item.declarations))
      if (hasStateDuplicates) return 'Style property is duplicated in this state.'

      const unsupported = parsed.flatMap((item) => (
        item.type === 'state' ? item.declarations : [item]
      )).find((declaration) => (
        declaration.value.type === 'literal'
        && StyleValueSupport.check(declaration.property, declaration.value.value) === 'unsupported'
      ))
      if (unsupported != null) {
        return `'${unsupported.value.value}' is not supported for '${unsupported.property}' in this runtime.`
      }

      return null
    } catch {
      return 'Invalid properties.'
    }
  }

  export const validateStyleKeyframes = (value: string): string | null => {
    try {
      const parsed: unknown = JSON.parse(value)
      if (!Array.isArray(parsed)) return 'Invalid keyframes.'

      const frameIds = parsed.flatMap((item) => (
        item != null
        && typeof item === 'object'
        && typeof (item as { frameId?: unknown }).frameId === 'string'
          ? [(item as { frameId: string }).frameId]
          : []
      ))
      if (frameIds.length !== parsed.length || new Set(frameIds).size !== frameIds.length) {
        return 'Keyframe identity is invalid.'
      }

      const hasInvalidFrame = parsed.some((item) => {
        if (item == null || typeof item !== 'object') return true
        const frame = item as {
          selectors?: unknown
          declarations?: unknown
        }
        if (
          !Array.isArray(frame.selectors)
          || frame.selectors.length === 0
          || !Array.isArray(frame.declarations)
        ) return true

        const invalidSelector = frame.selectors.some((selector) => {
          if (selector == null || typeof selector !== 'object') return true
          const candidate = selector as { type?: unknown; value?: unknown }
          return candidate.type !== 'offset'
            || typeof candidate.value !== 'number'
            || !Number.isFinite(candidate.value)
            || candidate.value < 0
            || candidate.value > 100
        })
        if (invalidSelector) return true

        const offsets = frame.selectors.map((selector) => (
          (selector as { value: number }).value
        ))
        if (new Set(offsets).size !== offsets.length) return true

        return frame.declarations.some((declaration) => (
          declaration == null
          || typeof declaration !== 'object'
          || (declaration as { type?: unknown }).type !== 'declaration'
          || !isStyleRule(declaration)
          || (
            StylePropertyCatalog.isAnimationProperty(
              String((declaration as { property?: unknown }).property ?? ''),
            )
            && String((declaration as { property?: unknown }).property ?? '')
              .trim().toLowerCase() !== 'animation-timing-function'
          )
        )) || StylePropertyName.hasDuplicates(frame.declarations)
      })

      return hasInvalidFrame ? 'Fill all keyframe selectors and properties.' : null
    } catch {
      return 'Invalid keyframes.'
    }
  }

  export const validateStyleAnimations = (
    field: StyleAnimationsField,
    value: string,
  ): string | null => {
    try {
      const parsed: unknown = JSON.parse(value)
      if (!Array.isArray(parsed)) return 'Invalid animations.'
      const states = parsed.map((item) => (
        item != null && typeof item === 'object'
          ? (item as { state?: unknown }).state ?? 'default'
          : Symbol()
      ))
      if (new Set(states).size !== states.length) return 'Animation state is duplicated.'

      const referenceIds = new Set<string>()
      for (const value of parsed) {
        if (value == null || typeof value !== 'object') return 'Invalid animations.'
        const rule = value as { type?: unknown; state?: unknown; mode?: unknown; items?: unknown }
        if (
          rule.type !== 'animation'
          || (rule.state != null && (
            typeof rule.state !== 'string'
            || !['hover', 'focus', 'focus-visible', 'active', 'disabled', 'checked'].includes(rule.state)
          ))
          || (rule.mode !== 'none' && rule.mode !== 'custom')
          || !Array.isArray(rule.items)
          || (rule.mode === 'none' && rule.items.length > 0)
          || (rule.mode === 'custom' && rule.items.length === 0)
        ) return 'Fill all animation settings.'

        for (const value of rule.items) {
          if (value == null || typeof value !== 'object') return 'Fill all animation settings.'
          const item = value as Record<string, unknown>
          if (
            typeof item.referenceId !== 'string'
            || item.referenceId.length === 0
            || referenceIds.has(item.referenceId)
            || typeof item.keyframesId !== 'string'
            || field.options.every((option) => option.value !== item.keyframesId)
          ) return 'Select valid local Keyframes for every animation.'
          referenceIds.add(item.referenceId)
          const valueKeys = [
            'duration', 'timingFunction', 'delay', 'iterationCount', 'direction',
            'fillMode', 'playState', 'composition', 'timeline', 'rangeStart', 'rangeEnd',
          ]
          if (valueKeys.some((key) => !isStyleValue(item[key]))) {
            return 'Fill all animation settings.'
          }
        }
      }
      return null
    } catch {
      return 'Invalid animations.'
    }
  }

  export const validateStyleApplications = (
    field: StyleApplicationsField,
    value: string,
  ): string | null => {
    try {
      const parsed = JSON.parse(value)
      if (!Array.isArray(parsed)) return 'Invalid styles.'

      const referenceIds = parsed
        .map((item) => (
          item != null && typeof item === 'object'
            ? (item as { referenceId?: unknown }).referenceId
            : undefined
        ))
        .filter((referenceId): referenceId is string => typeof referenceId === 'string')
      if (new Set(referenceIds).size !== referenceIds.length) return 'Reference is duplicated.'

      const hasInvalid = parsed.some((item) => {
        if (item == null || typeof item !== 'object') return true

        const ref = item as {
          referenceId?: unknown
          styleId?: unknown
          condition?: unknown
          arguments?: unknown
        }

        const condition = ref.condition as {
          type?: unknown
          source?: unknown
        } | null

        if (
          typeof ref.referenceId !== 'string'
          || ref.referenceId.length === 0
          || typeof ref.styleId !== 'string'
          || ref.styleId.length === 0
          || field.options.every((option) => option.value !== ref.styleId)
          || !Array.isArray(ref.arguments)
          || (
            condition != null
            && (
              condition.type !== 'formula'
              || typeof condition.source !== 'string'
              || condition.source.trim().length === 0
            )
          )
        ) return true

        const resolution = field.getResolution?.(ref.styleId)
        if (resolution == null || resolution.issues.length > 0) return true

        const argumentsValue = ref.arguments as unknown[]
        if (argumentsValue.length !== resolution.parameters.length) return true

        return resolution.parameters.some((parameter) => {
          const matches = argumentsValue.filter((item) => (
            item != null
            && typeof item === 'object'
            && (item as { parameterId?: unknown }).parameterId === parameter.parameterId
          ))
          if (matches.length !== 1) return true

          const argument = matches[0] as { binding?: unknown }
          return isInvalidStyleArgumentBinding(argument.binding, parameter, false)
        })
      })

      return hasInvalid ? 'Select valid styles.' : null
    } catch {
      return 'Invalid styles.'
    }
  }

  export const validateStyleBases = (field: StyleBasesField, value: string): string | null => {
    try {
      const parsed = JSON.parse(value)
      if (!Array.isArray(parsed)) return 'Invalid inheritance.'

      const referenceIds = parsed
        .map((item) => (
          item != null && typeof item === 'object'
            ? (item as { referenceId?: unknown }).referenceId
            : undefined
        ))
        .filter((referenceId): referenceId is string => typeof referenceId === 'string')
      if (new Set(referenceIds).size !== referenceIds.length) return 'Reference is duplicated.'

      const hasInvalid = parsed.some((item) => {
        if (item == null || typeof item !== 'object') return true

        const base = item as {
          referenceId?: unknown
          styleId?: unknown
          condition?: unknown
          arguments?: unknown
        }
        const condition = base.condition as {
          type?: unknown
          source?: unknown
        } | null

        if (
          typeof base.referenceId !== 'string'
          || base.referenceId.length === 0
          || typeof base.styleId !== 'string'
          || base.styleId.length === 0
          || field.options.every((option) => option.value !== base.styleId)
          || !Array.isArray(base.arguments)
          || (
            condition != null
            && (
              condition.type !== 'formula'
              || typeof condition.source !== 'string'
              || condition.source.trim().length === 0
            )
          )
        ) return true

        const resolution = field.getResolution?.(base.styleId)
        if (resolution == null || resolution.issues.length > 0) return true

        const argumentsValue = base.arguments as unknown[]
        const typedArguments = argumentsValue.filter((item): item is StyleElement.Argument => (
          item != null && typeof item === 'object'
        ))
        if (
          typedArguments.length !== argumentsValue.length
          || StyleArgumentContract.getInvariantError(
            typedArguments,
            resolution.parameters,
            'inheritance',
          ) != null
        ) return true
        return argumentsValue.some((item) => {
          if (item == null || typeof item !== 'object') return true
          const argument = item as {
            parameterId?: unknown
            binding?: unknown
          }
          if (typeof argument.parameterId !== 'string') return true

          const parameter = resolution?.parameters.find((candidate) => (
            candidate.parameterId === argument.parameterId
          ))
          if (parameter == null) return true
          return isInvalidStyleArgumentBinding(argument.binding, parameter, true)
        })
      })

      if (hasInvalid) return 'Select valid inherited styles.'

      const exposedParameters = [...(field.ownerParameters ?? [])]
      parsed.forEach((item) => {
        const base = item as {
          styleId: string
          arguments: Array<{
            parameterId?: unknown
            binding?: unknown
          }>
        }
        const resolution = field.getResolution?.(base.styleId)
        resolution?.parameters.forEach((parameter) => {
          const argument = base.arguments.find((candidate) => (
            candidate.parameterId === parameter.parameterId
          ))
          if (isResolvedStyleArgument(argument?.binding, parameter)) return
          exposedParameters.push(parameter)
        })
      })

      const conflictingParameter = exposedParameters.find((parameter, index) => (
        exposedParameters.some((candidate, candidateIndex) => (
          candidateIndex !== index
          && candidate.id === parameter.id
          && candidate.sourceStyleId !== parameter.sourceStyleId
        ))
      ))

      return conflictingParameter == null
        ? null
        : `Parameter '${conflictingParameter.id}' conflicts between inherited styles.`
    } catch {
      return 'Invalid inheritance.'
    }
  }

  const isResolvedStyleArgument = (
    binding: unknown,
    parameter: StyleParameterCatalog.Parameter,
  ): boolean => {
    if (binding == null || typeof binding !== 'object') return false

    const candidate = binding as {
      type?: unknown
    }
    if (candidate.type === 'delegate') return false
    if (candidate.type === 'default') return parameter.defaultValue !== undefined
    return candidate.type === 'value'
  }

  const isInvalidStyleArgumentBinding = (
    binding: unknown,
    parameter: StyleParameterCatalog.Parameter,
    allowDelegate: boolean,
  ): boolean => {
    if (binding == null || typeof binding !== 'object') return true

    const candidate = binding as {
      type?: unknown
      value?: unknown
    }
    if (candidate.type === 'delegate') return !allowDelegate
    if (candidate.type === 'default') return parameter.defaultValue === undefined
    if (candidate.type !== 'value' || candidate.value == null || typeof candidate.value !== 'object') {
      return true
    }

    const parameterValue = candidate.value as {
      type?: unknown
      value?: unknown
      source?: unknown
    }
    if (parameterValue.type === 'formula') {
      return typeof parameterValue.source !== 'string'
        || parameterValue.source.trim().length === 0
    }
    if (parameterValue.type === 'literal') {
      const expectedType = parameter.valueType === 'color' ? 'string' : parameter.valueType
      return typeof parameterValue.value !== expectedType
    }
    return true
  }

  export const validateTagAttributes = (
    value: string,
    tagName?: HtmlTag.TagName,
  ): string | null => {
    try {
      const parsed = JSON.parse(value)
      if (!Array.isArray(parsed)) return 'Invalid attributes.'

      const hasInvalid = parsed.some((item) => !isTagAttribute(item))
      if (hasInvalid) return 'Fill all attributes.'

      const definitionKeys = parsed.map((item) => {
        const attribute = item as { type: 'attribute' | 'event', name: string }
        const namespace = attribute.type === 'event' ? 'event' : 'value'
        return `${namespace}:${attribute.name.toLowerCase()}`
      })
      if (new Set(definitionKeys).size !== definitionKeys.length) {
        return 'Attribute or event is duplicated.'
      }

      if (tagName != null) {
        for (const item of parsed) {
          const attribute = item as {
            type: 'attribute' | 'event'
            name: string
            value?: { type?: unknown, value?: unknown }
          }
          if (attribute.type === 'event') continue
          const policy = TagAttributeCatalog.resolvePolicy(tagName, attribute.name)
          if (policy.status === 'reserved') {
            const replacement = policy.replacement == null ? '' : ` ${policy.replacement}`
            return `Attribute '${attribute.name}' is reserved by Mebaco. ${policy.reason}${replacement}`
          }
          if (policy.status === 'unknown') {
            if (attribute.value?.type !== 'formula') {
              return `Unknown attribute '${attribute.name}' requires a formula.`
            }
            continue
          }
          const definition = policy.definition
          if (
            attribute.value?.type === 'literal'
            && typeof attribute.value.value !== definition.primitiveType
          ) {
            return `Use a ${definition.primitiveType} literal for ${attribute.name}.`
          }
        }
      }

      return null
    } catch {
      return 'Invalid attributes.'
    }
  }

  export const validateObjectShape = (
    field: ObjectShapeField,
    value: string,
  ): string | null => {
    const shape = ObjectShape.parse(value)
    if (shape == null) return 'Invalid Object definition.'
    return ObjectShape.validate(shape, field.objectOptions, field.namedTypeOptions)
  }

  export const validateUnionDefinition = (
    field: UnionDefinitionField,
    value: string,
  ): string | null => {
    const definition = UnionDefinition.parse(value)
    if (definition == null) return 'Invalid Union definition.'
    return UnionDefinition.validate(definition, field.objectOptions)
  }

  export const validateSignatureDefinition = (
    field: SignatureDefinitionField,
    value: string,
  ): string | null => {
    const definition = SignatureDefinition.parse(value)
    if (definition == null) return 'Invalid Signature definition.'
    return SignatureDefinition.validate(
      definition,
      field.objectOptions,
      field.namedTypeOptions,
    )
  }

  export const validateSwitchValueType = (
    field: SwitchValueTypeField,
    value: string,
  ): string | null => {
    const definition = SwitchValueType.parse(value)
    if (definition == null) return 'Select a valid Switch value type.'
    const error = SwitchValueType.validate(definition, field.literalUnionOptions)
    if (error != null) return error
    if (field.caseValueType == null) return null

    const primitive = SwitchValueType.getPrimitiveNameFromOptions(
      definition,
      field.literalUnionOptions,
    )
    if (primitive !== field.caseValueType) {
      return `Switch value type must remain ${field.caseValueType} while cases exist.`
    }

    const allowedValues = definition.type === 'primitive'
      ? definition.literals ?? null
      : field.literalUnionOptions.find((option) => (
          option.value === definition.unionTypeId
        ))?.values ?? null
    if (allowedValues == null) return null

    const invalidValues = (field.caseValues ?? []).filter((caseValue) => (
      !allowedValues.some((allowedValue) => Object.is(allowedValue, caseValue))
    ))
    if (invalidValues.length === 0) return null

    const values = invalidValues.map((value) => JSON.stringify(value)).join(', ')
    return `Existing Case ${invalidValues.length === 1 ? 'value is' : 'values are'} not allowed by the selected Switch value type: ${values}.`
  }

  export const validateBundleDefinition = (
    field: BundleDefinitionField,
    value: string,
  ): string | null => {
    try {
      const parsed: unknown = JSON.parse(value)
      if (!Array.isArray(parsed) || parsed.some((id) => typeof id !== 'string')) {
        return 'Select valid Launchers.'
      }
      if (new Set(parsed).size !== parsed.length) return 'Launcher is duplicated.'
      if (parsed.some((id) => field.options.every((option) => option.value !== id))) {
        return 'Remove missing Launchers.'
      }
      return null
    } catch {
      return 'Select valid Launchers.'
    }
  }

  const isStyleRule = (item: unknown): boolean => {
    if (item == null || typeof item !== 'object') return false

    const rule = item as {
      type?: unknown
      property?: unknown
      value?: unknown
      state?: unknown
      declarations?: unknown
    }

    if (rule.type === 'declaration') {
      return (
        typeof rule.property === 'string'
        && rule.property.length > 0
        && isStyleValue(rule.value)
      )
    }

    if (rule.type === 'state') {
      return (
        typeof rule.state === 'string'
        && ['hover', 'focus', 'focus-visible', 'active', 'disabled', 'checked'].includes(rule.state)
        && Array.isArray(rule.declarations)
        && rule.declarations.every((declaration) => (
          declaration != null
          && typeof declaration === 'object'
          && (declaration as { type?: unknown }).type === 'declaration'
          && isStyleRule(declaration)
        ))
      )
    }

    return false
  }

  const isStyleValue = (value: unknown): boolean => {
    if (value == null || typeof value !== 'object') return false

    const candidate = value as {
      type?: unknown
      value?: unknown
      source?: unknown
    }
    if (candidate.type === 'literal') {
      return typeof candidate.value === 'string' && candidate.value.length > 0
    }
    if (candidate.type === 'formula') {
      return typeof candidate.source === 'string' && candidate.source.trim().length > 0
    }

    return false
  }

  const isAttributeValue = (value: unknown): boolean => {
    if (value == null || typeof value !== 'object') return false

    const attrValue = value as {
      type?: unknown
      value?: unknown
      source?: unknown
    }

    switch (attrValue.type) {
      case 'literal':
        return ['string', 'number', 'boolean'].includes(typeof attrValue.value)
      case 'formula':
        return typeof attrValue.source === 'string' && attrValue.source.trim().length > 0
      default:
        return false
    }
  }

  const isTagAttribute = (item: unknown): boolean => {
    if (item == null || typeof item !== 'object') return false

    const attribute = item as {
      type?: unknown
      name?: unknown
      value?: unknown
      action?: unknown
      preventDefault?: unknown
      stopPropagation?: unknown
    }

    if (attribute.type === 'attribute') {
      return (
        typeof attribute.name === 'string'
        && attribute.name.length > 0
        && isAttributeValue(attribute.value)
      )
    }

    if (attribute.type === 'event') {
      const action = attribute.action as {
        type?: unknown
        source?: unknown
      } | null

      return (
        typeof attribute.name === 'string'
        && attribute.name.length > 0
        && typeof attribute.preventDefault === 'boolean'
        && typeof attribute.stopPropagation === 'boolean'
        && action != null
        && action.type === 'script'
        && typeof action.source === 'string'
      )
    }

    return false
  }
}

export default ElementEditSchema
