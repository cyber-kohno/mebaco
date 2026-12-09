<script lang="ts">
  import TreeStore from '@system/workspace/tree/state'
  import AssetContentEditor from '@system/workspace/element-editor/asset/AssetContentEditor.svelte'
  import StylePropsEditor from '@system/workspace/element-editor/view/style/StylePropsEditor.svelte'
  import StyleAnimationsEditor from '@system/workspace/element-editor/view/style/StyleAnimationsEditor.svelte'
  import StyleBasesEditor from '@system/workspace/element-editor/view/style/StyleBasesEditor.svelte'
  import TransitionImportsEditor from '@system/workspace/element-editor/app/import/TransitionImportsEditor.svelte'
  import DebugResourceBindingsEditor from '@system/workspace/element-editor/debug/DebugResourceBindingsEditor.svelte'
  import DebugLaunchShortcutsEditor from '@system/workspace/element-editor/debug/DebugLaunchShortcutsEditor.svelte'
  import DebugLogOverridesEditor from '@system/workspace/element-editor/debug/DebugLogOverridesEditor.svelte'
  import { parseNodeId, readDrafts } from '@system/workspace/element-editor/debug/debug-log-overrides'
  import StyleMonitorEditor from '@system/runtime/style/StyleMonitorEditor.svelte'
  import TagStyleMonitorEditor from '@system/runtime/style/TagStyleMonitorEditor.svelte'
  import TagAttributesEditor from '@system/workspace/element-editor/view/TagAttributesEditor.svelte'
  import TagRefKeyEditor from '@system/workspace/element-editor/view/TagRefKeyEditor.svelte'
  import TagPartialKeyEditor from '@system/workspace/element-editor/view/TagPartialKeyEditor.svelte'
  import ColorSwatch from '@system/ui/color/ColorSwatch.svelte'
  import FormulaField from '@system/ui/formula/FormulaField.svelte'
  import ActionField from '@system/ui/script/ActionField.svelte'
  import FunctionCodeField from '@system/ui/script/FunctionCodeField.svelte'
  import ValueSourceField from '@system/ui/input/ValueSourceField.svelte'
  import ObjectShapeEditor from '@system/workspace/element-editor/type-system/object/ObjectShapeEditor.svelte'
  import UnionDefinitionEditor from '@system/workspace/element-editor/type-system/union/UnionDefinitionEditor.svelte'
  import SignatureDefinitionEditor from '@system/workspace/element-editor/type-system/signature/SignatureDefinitionEditor.svelte'
  import ComponentBindingsEditor from '@system/workspace/element-editor/component/ComponentBindingsEditor.svelte'
  import SwitchValueTypeEditor from '@system/workspace/element-editor/directive/SwitchValueTypeEditor.svelte'
  import ValueTypeEditor from '@system/workspace/element-editor/type-system/ValueTypeEditor.svelte'
  import ValueTypeDefinition from '@system/model/type-system/value-type-definition'
  import ComponentReference from '@system/model/component/component-reference'
  import type { MonacoInjection } from '@system/model/code-analysis/injection'
  import { MebacoInjectionSource } from '@system/model/code-analysis/source'
  import FieldValidationIndicator from '@system/ui/validation/FieldValidationIndicator.svelte'
  import ValidationIssue from '@system/ui/validation/validation-issue'
  import ElementDialog from '../element-dialog-controller'
  import type ElementDialogStore from '../element-dialog-store'
  import { elementDialogStore } from '../element-dialog-store'
  import ElementEditSchema from '../element-edit-schema'
  import FunctionScope from '@system/model/function/function-scope'
  import FunctionDefinition from '@system/model/function/function-definition'
  import SignatureReferencePreview from '@system/workspace/element-editor/type-system/signature/SignatureReferencePreview.svelte'
  import ElementUpdateTransaction from '../element-update-transaction'
  import ElementUpdatePreflight from '../element-update-preflight'
  import {
    ConfirmDialogController,
    confirmDialogStore,
  } from '@system/ui/feedback/confirm'
  import BundleDefinitionEditor from '@system/workspace/element-editor/release/BundleDefinitionEditor.svelte'
  import StyleKeyframesEditor from '@system/workspace/element-editor/view/style/StyleKeyframesEditor.svelte'
  import TextSourceEditor from '@system/workspace/element-editor/view/TextSourceEditor.svelte'
  import ElementDialogDirty from '../element-dialog-dirty'
  import ElementAutoVerification from '../element-auto-verification'
  import SuggestTextInput from '@system/ui/input/SuggestTextInput.svelte'
  import EffectDependenciesEditor from '@system/workspace/element-editor/variable/store/EffectDependenciesEditor.svelte'
  import HtmlTag from '@system/model/element/html-tag'
  import { translate, translatorStore } from '@system/application/localization'
  import ElementUpdateResultPresentation from '../presentation/element-update-result-presentation'
  import McpEditSessionState from '@system/mcp/mcp-edit-session-state'
  import McpUserEditGuard from '@system/mcp/mcp-user-edit-guard'

  let values = $state<Record<string, string>>({})
  let touched = $state<Record<string, boolean>>({})
  let activeTab = $state<string | null>(null)
  let importingAsset = $state(false)
  const rootNodeStore = TreeStore.rootNode
  const editSessionStore = McpEditSessionState.store

  const isRequiredField = (field: ElementEditSchema.Field): boolean => (
    'required' in field && field.required === true
  )

  const isReadOnlyField = (field: ElementEditSchema.Field): boolean => (
    field.readOnly === true
    || ($elementDialogStore?.mode === 'update' && field.readOnlyOnUpdate === true)
  )

  const isDisabledSelect = (field: ElementEditSchema.SelectField): boolean => (
    isReadOnlyField(field)
    || (field.disabledWhileAssetContent != null
      && (importingAsset || Boolean(values[field.disabledWhileAssetContent])))
  )

  const isFieldValid = (
    key: string,
  ): boolean => {
    const dependency = $elementDialogStore?.schema.fields.find(
      (candidate) => candidate.key === key,
    )
    return dependency != null && getError(dependency) == null
  }

  const isDisabledCheckbox = (
    field: ElementEditSchema.CheckboxField,
  ): boolean => {
    if (isReadOnlyField(field)) return true
    if (field.enabledWhenValid == null) return false
    return !isFieldValid(field.enabledWhenValid)
  }

  const resetFields = (
    keys: readonly string[],
  ) => {
    const fields = $elementDialogStore?.schema.fields ?? []
    keys.forEach((key) => {
      const target = fields.find((candidate) => candidate.key === key)
      values[key] = target?.defaultValue ?? ''
      touched[key] = false
    })
  }

  const assertReadOnlyFieldsUnchanged = (
    session: ElementDialogStore.UpdateSession,
  ) => {
    const initialValues = session.schema.getInitialValues(session.element)
    const changedField = session.schema.fields.find((field) => (
      (field.readOnly === true || field.readOnlyOnUpdate === true)
      && values[field.key] !== initialValues[field.key]
    ))
    if (changedField != null) throw new ElementEditSchema.ReadOnlyFieldMutationError(changedField)
  }

  $effect(() => {
    const session = $elementDialogStore
    importingAsset = false
    if (session == null) {
      values = {}
      touched = {}
      activeTab = null
      return
    }

    values = ElementDialogDirty.getInitialValues(session)
    touched = session.mode === 'create'
      ? Object.fromEntries(
          session.schema.fields
            .filter(isRequiredField)
            .map((field) => [field.key, true]),
        )
      : {}
    activeTab = session.schema.tabs?.[0]?.id ?? null
  })

  const getError = (field: ElementEditSchema.Field): string | null => {
    const value = values[field.key] ?? ''

    switch (field.type) {
      case 'text':
        return ElementEditSchema.validateText(field, value, values)
      case 'select':
        return ElementEditSchema.validateSelect(field, value)
      case 'number':
        return ElementEditSchema.validateNumber(field, value)
      case 'checkbox':
      case 'heading':
      case 'description':
        return null
      case 'literal':
        return ElementEditSchema.validateLiteral(field, value, values)
      case 'formula':
        return ElementEditSchema.validateFormula(
          field,
          value,
          getInjectionSource('expression'),
        )
      case 'script':
        return ElementEditSchema.validateScript(field, value)
      case 'effectDependencies':
        return ElementEditSchema.validateEffectDependencies(value)
      case 'code':
        return ElementEditSchema.validateCode(field, value)
      case 'textSource':
        return ElementEditSchema.validateTextSource(field, value)
      case 'valueSource':
        return ElementEditSchema.validateValueSource(field, value, values)
      case 'valueType':
        return ElementEditSchema.validateValueType(field, value)
      case 'styleProps':
        return ElementEditSchema.validateStyleProps(value)
      case 'styleAnimations':
        return ElementEditSchema.validateStyleAnimations(field, value)
      case 'styleKeyframes':
        return ElementEditSchema.validateStyleKeyframes(value)
      case 'styleApplications':
        return ElementEditSchema.validateStyleApplications(field, value)
      case 'styleBases':
        return ElementEditSchema.validateStyleBases(field, value)
      case 'styleMonitor':
      case 'tagStyleMonitor':
      case 'assetContent':
      case 'transitionImports':
      case 'resourceImports':
      case 'storageImports':
      case 'resourceBindings':
      case 'debugLaunchShortcuts':
        return null
      case 'debugLogOverrides':
        return readDrafts(value).some((rule) => parseNodeId(rule.nodeId) == null)
          ? 'Enter a positive whole number for each node ID.' : null
      case 'bundleDefinition':
        return ElementEditSchema.validateBundleDefinition(field, value)
      case 'tagAttributes':
        return ElementEditSchema.validateTagAttributes(
          value,
          HtmlTag.isTagName(values[field.tagNameKey])
            ? values[field.tagNameKey] as HtmlTag.TagName
            : undefined,
        )
      case 'tagRefKey':
        return ElementEditSchema.validateTagRefKey(
          value,
          getInjectionSource('expression'),
        )
      case 'tagPartialKey':
        return ElementEditSchema.validateTagPartialKey(
          value,
          getInjectionSource('expression'),
        )
      case 'objectShape':
        return ElementEditSchema.validateObjectShape(field, value)
      case 'unionDefinition':
        return ElementEditSchema.validateUnionDefinition(field, value)
      case 'signatureDefinition':
        return ElementEditSchema.validateSignatureDefinition(field, value)
      case 'componentBindings': {
        const component = field.components.find(
          (candidate) => candidate.componentId === values[field.componentIdKey],
        )
        return ComponentReference.validateBindings(value, component)
      }
      case 'switchValueType':
        return ElementEditSchema.validateSwitchValueType(field, value)
    }
  }

  const canSubmit = () => {
    const session = $elementDialogStore
    if (session == null || $editSessionStore != null || importingAsset) return false

    return session.schema.fields
      .filter(isVisibleField)
      .every((field) => getError(field) == null)
  }

  const isVisibleField = (field: ElementEditSchema.Field): boolean => {
    if (field.visibleWhenValid != null && !isFieldValid(field.visibleWhenValid)) return false

    if (
      field.visibleWhen != null
      && values[field.visibleWhen.key] !== field.visibleWhen.value
    ) return false

    return field.visibleWhenAll?.every(
      (condition) => values[condition.key] === condition.value,
    ) ?? true
  }

  const isActiveTabField = (field: ElementEditSchema.Field): boolean => {
    const tabs = $elementDialogStore?.schema.tabs
    if (tabs == null || tabs.length === 0) return true
    return (field.tab ?? tabs[0].id) === activeTab
  }

  const visibleFields = () => (
    $elementDialogStore?.schema.fields
      .filter(isVisibleField)
      .filter(isActiveTabField)
    ?? []
  )

  const formulaLabelFieldTypes = new Set<ElementEditSchema.Field['type']>([
    'textSource',
    'valueSource',
    'styleProps',
    'styleKeyframes',
    'styleAnimations',
    'styleApplications',
    'styleBases',
    'tagRefKey',
    'tagPartialKey',
    'componentBindings',
  ])

  const renderedFields = () => (
    $elementDialogStore?.schema.fields
      .filter(isVisibleField)
      .filter((field) => (
        isActiveTabField(field)
        || formulaLabelFieldTypes.has(field.type)
      ))
    ?? []
  )

  const getSelectedOption = (
    field: ElementEditSchema.SelectField,
  ): ElementEditSchema.SelectOption | null => (
    field.options.find((option) => option.value === (values[field.key] ?? '')) ?? null
  )

  const getTargetNodeId = (): number | null => {
    const session = $elementDialogStore
    if (session == null) return null
    return session.mode === 'create' ? session.parentNodeId : session.nodeId
  }

  const getInjectionSource = (
    mode: MonacoInjection.Mode,
    eventType?: string,
  ): string | undefined => {
    const targetNodeId = getTargetNodeId()
    if (targetNodeId == null) return undefined
    return MebacoInjectionSource.createForNode(
      $rootNodeStore,
      targetNodeId,
      mode,
      $elementDialogStore?.mode === 'create',
      eventType,
    )
  }

  const getAllowAwait = (
    field: ElementEditSchema.FormulaField | ElementEditSchema.ScriptField | ElementEditSchema.CodeField,
  ): boolean => {
    if (field.type === 'code') return field.getAllowAwait(values)
    if (field.type === 'script' && field.allowAwait === true) return true
    if (field.type === 'formula' && field.getAllowAwait != null) {
      return field.getAllowAwait(values)
    }
    if (field.allowAwaitInAsyncFunction !== true) return false
    const targetNodeId = getTargetNodeId()
    if (targetNodeId == null) return false
    const owner = FunctionScope.findOwnerFunction($rootNodeStore, targetNodeId)
    return owner != null
      && FunctionDefinition.getAsync($rootNodeStore, owner.element)
  }

  const submit = async () => {
    if (!McpUserEditGuard.allows()) return
    const session = $elementDialogStore
    if (session == null || !canSubmit()) return

    if (session.mode === 'create') {
      const element = session.schema.create(values)
      const nodeId = TreeStore.addChildAndGetId(session.parentNodeId, element, session.insertIndex)
      ElementDialog.commitAssetFiles(session, element)
      ElementDialog.close()
      await session.schema.afterCreate?.(element, nodeId)
      await ElementAutoVerification.verify(nodeId)
      return
    } else {
      try {
        assertReadOnlyFieldsUnchanged(session)
        const element = session.schema.update(session.element, values)
        const confirmed = await ElementUpdatePreflight.confirm(
          $rootNodeStore,
          session.nodeId,
          session.element,
          element,
        )
        if (!confirmed || !ElementDialog.isCurrent(session) || !McpUserEditGuard.allows()) return
        const result = ElementUpdateTransaction.commit(
          $rootNodeStore,
          session.nodeId,
          session.element,
          element,
        )

        ElementDialog.commitAssetFiles(session, element)
        ElementDialog.close()
        await ElementAutoVerification.verify(session.nodeId)
        const messages = ElementUpdateResultPresentation.createMessages(result)
        if (messages.length > 0) {
          void ConfirmDialogController.openNotice({
            title: translate('workspace.elementUpdate.result.title'),
            message: messages,
          })
        }
        return
      } catch (error) {
        console.error('Failed to update element:', error)
        await ConfirmDialogController.openNotice({
          title: translate('workspace.elementUpdate.failed.title'),
          message: [
            translate('workspace.elementUpdate.failed.message'),
            ...(error instanceof Error
              ? [translate('common.error.details', { message: error.message })]
              : []),
          ],
        })
        return
      }
    }

    ElementDialog.close()
  }

  const requestClose = async () => {
    const session = $elementDialogStore
    if (session == null) return
    if (!ElementDialogDirty.isDirty(session, values)) {
      ElementDialog.close()
      return
    }

    const discard = await ConfirmDialogController.open({
      tone: 'warning',
      title: translate('workspace.elementEditor.close.title'),
      message: translate('workspace.elementEditor.close.message'),
      choices: [
        { label: translate('common.action.keepEditing'), role: 'cancel' },
        { label: translate('common.action.discard'), role: 'proceed' },
      ],
    })
    if (discard && ElementDialog.isCurrent(session)) ElementDialog.close()
  }

  const handleDialogKeydown = (event: KeyboardEvent) => {
    if ($elementDialogStore == null) return
    if (event.key !== 'Escape') return
    if ($confirmDialogStore != null) return

    event.preventDefault()
    event.stopPropagation()
    void requestClose()
  }
</script>

<svelte:window onkeydown={handleDialogKeydown} />

{#if $elementDialogStore != null}
  <div class="scrim" role="presentation"></div>
  {@const title = $elementDialogStore.mode === 'create' ? $elementDialogStore.schema.createTitle : $elementDialogStore.schema.updateTitle}
  <section
    class="dialog"
    class:wide-dialog={$elementDialogStore.schema.fields.some((field) => (
      field.type === 'objectShape' || field.type === 'signatureDefinition'
      || field.type === 'styleKeyframes'
      || field.type === 'styleAnimations'
      || field.type === 'transitionImports'
      || field.type === 'resourceImports'
      || field.type === 'storageImports'
      || field.type === 'resourceBindings'
      || field.type === 'bundleDefinition'
      || field.type === 'effectDependencies'
      || field.type === 'debugLogOverrides'
    ))}
    aria-label={title}
  >
    <header class="dialog-header">
      <button type="button" onclick={() => { void requestClose() }}>{$translatorStore('common.action.cancel')}</button>
      <button type="button" disabled={!canSubmit()} onclick={submit}>
        {$translatorStore($elementDialogStore.mode === 'create' ? 'common.action.create' : 'common.action.update')}
      </button>
    </header>

    {#if $editSessionStore != null}
      <p role="status">{$translatorStore('mcp.edit.userEditBlocked')}</p>
    {/if}

    <div
      class="dialog-body"
      class:contained-scroll={visibleFields().some((field) => (
        field.type === 'styleProps'
        || field.type === 'styleAnimations'
        || field.type === 'styleKeyframes'
        || field.type === 'styleApplications'
        || field.type === 'styleBases'
        || field.type === 'styleMonitor'
        || field.type === 'tagStyleMonitor'
        || field.type === 'tagAttributes'
        || field.type === 'objectShape'
        || field.type === 'signatureDefinition'
        || field.type === 'transitionImports'
        || field.type === 'resourceImports'
        || field.type === 'storageImports'
        || field.type === 'resourceBindings'
        || field.type === 'bundleDefinition'
        || field.type === 'effectDependencies'
        || field.type === 'debugLogOverrides'
        || field.type === 'code'
        || (field.type === 'script' && field.fillAvailable === true)
      ))}
    >
      <h2>{title}</h2>

      {#if $elementDialogStore.schema.tabs != null && $elementDialogStore.schema.tabs.length > 0}
        <div class="dialog-tabs" role="tablist" aria-label={`${title} sections`}>
          {#each $elementDialogStore.schema.tabs as tab}
            <button
              type="button"
              class:active={activeTab === tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              onclick={() => {
                activeTab = tab.id
              }}
            >
              {tab.label}
            </button>
          {/each}
        </div>
      {/if}

      {#each renderedFields() as field}
        {@const error = getError(field)}
        {@const issue = touched[field.key] === true && error != null ? ValidationIssue.fromMessage(error) : null}
        <div
          class="dialog-field-slot"
          class:inactive-tab-field={!isActiveTabField(field)}
        >
          {#if field.type === 'heading'}
          <div class="field-heading">{field.label}</div>
        {:else if field.type === 'description'}
          <div class="field-description">{field.label}</div>
        {:else if field.type === 'textSource'}
          <div class="field" data-validation-severity={issue?.severity}>
            <span class="field-label">
              {field.label}
              {#if issue != null}<FieldValidationIndicator {issue} />{/if}
            </span>
            <TextSourceEditor
              value={values[field.key] ?? field.defaultValue ?? ''}
              injectionSource={getInjectionSource('expression')}
              maxLiteralLength={field.maxLiteralLength}
              errorMessage={touched[field.key] === true ? error : null}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'styleProps'}
          <div class="field contained-editor-field" data-validation-severity={issue?.severity}>
            <span class="field-label">
              {field.label}
              {#if issue != null}<FieldValidationIndicator {issue} />{/if}
            </span>
            <StylePropsEditor
              value={values[field.key] ?? '[]'}
              errorMessage={touched[field.key] === true ? error : null}
              formulaInjectionSource={getInjectionSource('expression')}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'styleKeyframes'}
          <div class="field contained-editor-field" data-validation-severity={issue?.severity}>
            <span class="field-label">
              {field.label}
              {#if issue != null}<FieldValidationIndicator {issue} />{/if}
            </span>
            <StyleKeyframesEditor
              value={values[field.key] ?? field.defaultValue ?? '[]'}
              errorMessage={touched[field.key] === true ? error : null}
              formulaInjectionSource={getInjectionSource('expression')}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'styleAnimations'}
          <div class="field contained-editor-field" data-validation-severity={issue?.severity}>
            <span class="field-label">
              {field.label}
              {#if issue != null}<FieldValidationIndicator {issue} />{/if}
            </span>
            <StyleAnimationsEditor
              value={values[field.key] ?? field.defaultValue ?? '[]'}
              options={field.options}
              errorMessage={touched[field.key] === true ? error : null}
              formulaInjectionSource={getInjectionSource('expression')}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'styleApplications'}
          <div class="field contained-editor-field" data-validation-severity={issue?.severity}>
            <span class="field-label">
              {field.label}
              {#if issue != null}<FieldValidationIndicator {issue} />{/if}
            </span>
            <StyleBasesEditor
              value={values[field.key] ?? '[]'}
              options={field.options}
              getResolution={field.getResolution}
              getPreview={field.getPreview}
              formulaInjectionSource={getInjectionSource('expression')}
              usage="application"
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'styleBases'}
          <div class="field contained-editor-field" data-validation-severity={issue?.severity}>
            <span class="field-label">
              {field.label}
              {#if issue != null}<FieldValidationIndicator {issue} />{/if}
            </span>
            <StyleBasesEditor
              value={values[field.key] ?? '[]'}
              options={field.options}
              getResolution={field.getResolution}
              getPreview={field.getPreview}
              formulaInjectionSource={getInjectionSource('expression')}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'styleMonitor'}
          <div class="field contained-editor-field">
            <span class="field-label">{field.label}</span>
            <StyleMonitorEditor
              rootNode={$rootNodeStore}
              nodeId={$elementDialogStore.mode === 'update' ? $elementDialogStore.nodeId : null}
              parentNodeId={$elementDialogStore.mode === 'create' ? $elementDialogStore.parentNodeId : null}
              styleName={values[field.idKey] ?? ''}
              rules={values[field.rulesKey] ?? '[]'}
              animations={values[field.animationsKey] ?? '[]'}
              bases={values[field.basesKey] ?? '[]'}
            />
          </div>
        {:else if field.type === 'tagStyleMonitor'}
          <div class="field contained-editor-field">
            <span class="field-label">{field.label}</span>
            <TagStyleMonitorEditor
              rootNode={$rootNodeStore}
              styles={values[field.stylesKey] ?? '[]'}
            />
          </div>
        {:else if field.type === 'tagAttributes'}
          <div class="field contained-editor-field" data-validation-severity={issue?.severity}>
            <span class="field-label">
              {field.label}
              {#if issue != null}<FieldValidationIndicator {issue} />{/if}
            </span>
            <TagAttributesEditor
              value={values[field.key] ?? '[]'}
              tagName={values[field.tagNameKey] ?? ''}
              formulaInjectionSource={getInjectionSource('expression')}
              getActionInjectionSource={(eventType) => getInjectionSource('action', eventType)}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'effectDependencies'}
          <div class="field contained-editor-field" data-validation-severity={issue?.severity}>
            <span class="field-label">
              {field.label}
              {#if issue != null}<FieldValidationIndicator {issue} />{/if}
            </span>
            <EffectDependenciesEditor
              value={values[field.key] ?? '[]'}
              injectionSource={getInjectionSource('expression')}
              errorMessage={touched[field.key] === true ? error : null}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'tagRefKey'}
          <div class="field" data-validation-severity={issue?.severity}>
            <span class="field-label">
              {field.label}
              {#if issue != null}<FieldValidationIndicator {issue} />{/if}
            </span>
            <TagRefKeyEditor
              value={values[field.key] ?? ''}
              injectionSource={getInjectionSource('expression')}
              errorMessage={touched[field.key] === true ? error : null}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'tagPartialKey'}
          <div class="field" data-validation-severity={issue?.severity}>
            <span class="field-label">
              {field.label}
              {#if issue != null}<FieldValidationIndicator {issue} />{/if}
            </span>
            <TagPartialKeyEditor
              value={values[field.key] ?? ''}
              injectionSource={getInjectionSource('expression')}
              errorMessage={touched[field.key] === true ? error : null}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'bundleDefinition'}
          <div class="field contained-editor-field" data-validation-severity={issue?.severity}>
            <span class="field-label">
              {field.label}
              {#if issue != null}<FieldValidationIndicator {issue} />{/if}
            </span>
            <BundleDefinitionEditor
              rootNode={$rootNodeStore}
              value={values[field.key] ?? '[]'}
              options={field.options}
              errorMessage={touched[field.key] === true ? error : null}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'objectShape'}
          <div class="field contained-editor-field object-shape-field" data-validation-severity={issue?.severity}>
            <span class="field-label">
              {field.label}
              {#if issue != null}<FieldValidationIndicator {issue} />{/if}
            </span>
            <ObjectShapeEditor
              objectId={values[field.idKey] ?? ''}
              value={values[field.key] ?? '{"baseObjectIds":[],"properties":[]}'}
              objectOptions={field.objectOptions}
              namedTypeOptions={field.namedTypeOptions}
              errorMessage={touched[field.key] === true ? error : null}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'unionDefinition'}
          <div class="field" data-validation-severity={issue?.severity}>
            <span class="field-label">
              {field.label}
              {#if issue != null}<FieldValidationIndicator {issue} />{/if}
            </span>
            <UnionDefinitionEditor
              value={values[field.key] ?? field.defaultValue ?? ''}
              objectOptions={field.objectOptions}
              errorMessage={touched[field.key] === true ? error : null}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'signatureDefinition'}
          <div class="field contained-editor-field signature-definition-field" data-validation-severity={issue?.severity}>
            <SignatureDefinitionEditor
              signatureId={values[field.idKey] ?? ''}
              value={values[field.key] ?? field.defaultValue ?? ''}
              objectOptions={field.objectOptions}
              namedTypeOptions={field.namedTypeOptions}
              errorMessage={touched[field.key] === true ? error : null}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'componentBindings'}
          <div class="field" data-validation-severity={issue?.severity}>
            <span class="field-label">
              {field.label}
              {#if issue != null}<FieldValidationIndicator {issue} />{/if}
            </span>
            <ComponentBindingsEditor
              componentId={values[field.componentIdKey] ?? ''}
              value={values[field.key] ?? field.defaultValue ?? '[]'}
              components={field.components}
              injectionSource={getInjectionSource('expression')}
              errorMessage={touched[field.key] === true ? error : null}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'switchValueType'}
          <div class="field" class:read-only-field={isReadOnlyField(field)} data-validation-severity={issue?.severity}>
            <SwitchValueTypeEditor
              value={values[field.key] ?? field.defaultValue ?? ''}
              literalUnionOptions={field.literalUnionOptions}
              readOnly={isReadOnlyField(field)}
              errorMessage={touched[field.key] === true ? error : null}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'valueType'}
          <div class="field" class:read-only-field={isReadOnlyField(field)} data-validation-severity={issue?.severity}>
            <ValueTypeEditor
              value={values[field.key] ?? field.defaultValue ?? ''}
              objectOptions={field.objectOptions}
              namedTypeOptions={field.namedTypeOptions}
              allowSignature={field.allowSignature}
              readOnly={isReadOnlyField(field)}
              errorMessage={touched[field.key] === true ? error : null}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                resetFields(field.resetWhenChanged ?? [])
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'formula'}
          <div class="field" data-validation-severity={issue?.severity}>
            <span class="field-label">
              {field.label}
              {#if issue != null}<FieldValidationIndicator {issue} />{/if}
            </span>
            <FormulaField
              value={values[field.key] ?? ''}
              injectionSource={field.getInjectionSource?.(
                getInjectionSource('expression'),
                values,
              ) ?? getInjectionSource('expression')}
              expectedType={field.expectedType}
              expectedTypeText={field.getExpectedTypeText?.(values)}
              allowAwait={getAllowAwait(field)}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'script'}
          <div
            class="field"
            class:contained-editor-field={field.fillAvailable === true}
            data-validation-severity={issue?.severity}
          >
            <span class="field-label">
              {field.label}
              {#if issue != null}<FieldValidationIndicator {issue} />{/if}
            </span>
            <ActionField
              value={values[field.key] ?? ''}
              injectionSource={getInjectionSource('action')}
              allowAwait={getAllowAwait(field)}
              fillAvailable={field.fillAvailable === true}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'transitionImports'}
          <div class="field contained-editor-field">
            <span class="field-label">{field.label}</span>
            <TransitionImportsEditor
              value={values[field.key] ?? '[]'}
              options={field.options}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'assetContent'}
          {@const session = $elementDialogStore}
          <div class="field contained-editor-field">
            <span class="field-label">{field.label}</span>
            {#key session}
              <AssetContentEditor
                type={values[field.typeKey] === 'directory' ? 'directory' : 'file'}
                value={values[field.key] ?? ''}
                onBusyChange={(busy) => { if (session === $elementDialogStore) importingAsset = busy }}
                onValueChange={(value, files) => {
                  if (ElementDialog.stageAssetFiles(session, files)) {
                    values[field.key] = value
                    touched[field.key] = true
                  }
                }}
              />
            {/key}
          </div>
        {:else if field.type === 'resourceImports'}
          <div class="field contained-editor-field">
            <span class="field-label">{field.label}</span>
            <TransitionImportsEditor
              value={values[field.key] ?? field.defaultValue ?? '[]'}
              options={field.options}
              ariaLabel={field.itemLabel === 'Asset' ? 'Imported Assets' : 'Imported Resources'}
              description={field.itemLabel === 'Asset' ? 'Only selected Assets are available from $asset.' : 'Only selected Resources are available from $resource.'}
              emptyLabel={field.itemLabel === 'Asset' ? 'No imported Assets' : 'No imported Resources'}
              itemLabel={field.itemLabel ?? 'Resource'}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'resourceBindings'}
          <div class="field contained-editor-field">
            <span class="field-label">{field.label}</span>
            <DebugResourceBindingsEditor
              value={values[field.key] ?? '[]'}
              resources={field.resources}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'storageImports'}
          <div class="field contained-editor-field">
            <span class="field-label">{field.label}</span>
            <TransitionImportsEditor
              value={values[field.key] ?? field.defaultValue ?? '[]'}
              options={field.options}
              ariaLabel="Imported Storage"
              description="Only selected Storage items are available from $storage."
              emptyLabel="No imported Storage"
              itemLabel="Storage item"
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'debugLogOverrides'}
          <div class="field contained-editor-field log-overrides-field">
            <DebugLogOverridesEditor
              value={values[field.key] ?? '[]'}
              rootNode={$rootNodeStore}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'debugLaunchShortcuts'}
          <div class="field contained-editor-field">
            <span class="field-label">{field.label}</span>
            <DebugLaunchShortcutsEditor
              value={values[field.key] ?? '[]'}
              apps={field.apps}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'code'}
          <div class="field contained-editor-field" data-validation-severity={issue?.severity}>
            <span class="field-label">
              {field.label}
              {#if issue != null}<FieldValidationIndicator {issue} />{/if}
            </span>
            <FunctionCodeField
              value={values[field.key] ?? ''}
              injectionSource={getInjectionSource('code')}
              expectedTypeText={field.getExpectedTypeText(values)}
              functionParameters={field.getFunctionParameters(values)}
              allowAwait={getAllowAwait(field)}
              fillAvailable
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else if field.type === 'valueSource'}
          <div class="field" data-validation-severity={issue?.severity}>
            <span class="field-label">
              {field.label}
              {#if issue != null}<FieldValidationIndicator {issue} />{/if}
            </span>
            <ValueSourceField
              value={values[field.key] ?? field.defaultValue ?? ''}
              valueTypeDefinition={field.valueTypeDefinitionKey == null
                ? undefined
                : ValueTypeDefinition.parse(values[field.valueTypeDefinitionKey] ?? '') ?? undefined}
              valueType={field.valueTypeKey == null ? undefined : values[field.valueTypeKey] ?? 'string'}
              arrayDepth={field.arrayDepthKey == null ? undefined : Number(values[field.arrayDepthKey] ?? '0')}
              literalOnly={field.literalOnly === true}
              literalOptions={field.getLiteralOptions?.(values) ?? []}
              expectedTypeText={field.getExpectedTypeText?.(values)}
              typeDefaultLabel={field.getTypeDefaultLabel?.(values)}
              injectionSource={getInjectionSource('expression')}
              onValueChange={(nextValue) => {
                values[field.key] = nextValue
                touched[field.key] = true
              }}
            />
          </div>
        {:else}
          <label
            class="field"
            class:checkbox-field={field.type === 'checkbox'}
            class:disabled-checkbox-field={field.type === 'checkbox' && isDisabledCheckbox(field)}
            data-validation-severity={issue?.severity}
          >
            <span class="field-label">
              {field.label}
              {#if issue != null}<FieldValidationIndicator {issue} />{/if}
            </span>
            {#if field.type === 'text'}
              {#if field.suggestions != null && !isReadOnlyField(field)}
                <span
                  class="suggested-text-width"
                  class:id-width={field.width === 'id'}
                  class:tag-name-width={field.width === 'tagName'}
                  class:mode-width={field.width === 'mode'}
                  class:value-type-width={field.width === 'valueType'}
                  class:array-depth-width={field.width === 'arrayDepth'}
                  class:literal-union-width={field.width === 'literalUnion'}
                >
                  <SuggestTextInput
                    value={values[field.key] ?? ''}
                    options={field.suggestions}
                    validationMessage={issue?.message}
                    validationSeverity={issue?.severity}
                    onValueChange={(nextValue) => {
                      values[field.key] = nextValue
                      touched[field.key] = true
                    }}
                  />
                </span>
              {:else}
                <input
                  class:id-width={field.width === 'id'}
                  class:tag-name-width={field.width === 'tagName'}
                  class:mode-width={field.width === 'mode'}
                  class:value-type-width={field.width === 'valueType'}
                  class:array-depth-width={field.width === 'arrayDepth'}
                  class:literal-union-width={field.width === 'literalUnion'}
                  class:read-only-control={isReadOnlyField(field)}
                  type="text"
                  readonly={isReadOnlyField(field)}
                  value={values[field.key] ?? ''}
                  aria-invalid={issue == null ? undefined : true}
                  data-validation-severity={issue?.severity}
                  title={issue?.message}
                  oninput={(event) => {
                    values[field.key] = event.currentTarget.value
                    touched[field.key] = true
                  }}
                  onblur={() => {
                    touched[field.key] = true
                  }}
                />
              {/if}
            {/if}
            {#if field.type === 'select'}
              {@const selectedOption = getSelectedOption(field)}
              {@const disabled = isDisabledSelect(field)}
              <span class:select-with-detail={selectedOption?.detail != null}>
                <select
                  class:id-width={field.width === 'id'}
                  class:tag-name-width={field.width === 'tagName'}
                  class:mode-width={field.width === 'mode'}
                  class:value-type-width={field.width === 'valueType'}
                  class:array-depth-width={field.width === 'arrayDepth'}
                  class:literal-union-width={field.width === 'literalUnion'}
                  class:read-only-control={disabled}
                  value={values[field.key] ?? ''}
                  {disabled}
                  aria-invalid={issue == null ? undefined : true}
                  data-validation-severity={issue?.severity}
                  title={issue?.message}
                  onchange={(event) => {
                    const previousValue = values[field.key] ?? ''
                    if (isDisabledSelect(field)) {
                      event.currentTarget.value = previousValue
                      return
                    }
                    values[field.key] = event.currentTarget.value
                    field.clearWhenChanged?.forEach((key) => {
                      values[key] = ''
                      touched[key] = false
                    })
                    field.onValueChange?.(
                      previousValue,
                      event.currentTarget.value,
                      values,
                    )
                    touched[field.key] = true
                  }}
                  onblur={() => {
                    touched[field.key] = true
                  }}
                >
                  {#if field.required !== true || field.allowEmptyOption === true}
                    <option value=""></option>
                  {/if}
                  {#each field.options as option}
                    <option
                      value={option.value}
                      disabled={option.disabled === true}
                      title={option.disabledReason ?? option.title}
                    >{option.label ?? option.value}</option>
                  {/each}
                </select>
                {#if selectedOption?.detail != null}
                  <span class="select-detail" title={selectedOption.title ?? selectedOption.detail}>
                    {selectedOption.detail}
                  </span>
                {/if}
              </span>
              <SignatureReferencePreview text={selectedOption?.preview} />
            {/if}
            {#if field.type === 'number'}
              <input
                class:id-width={field.width === 'id'}
                class:tag-name-width={field.width === 'tagName'}
                class:mode-width={field.width === 'mode'}
                class:value-type-width={field.width === 'valueType'}
                class:array-depth-width={field.width === 'arrayDepth'}
                class:literal-union-width={field.width === 'literalUnion'}
                class:read-only-control={isReadOnlyField(field)}
                type="number"
                readonly={isReadOnlyField(field)}
                value={values[field.key] ?? ''}
                min={field.min}
                max={field.max}
                step={field.integer === true ? 1 : 'any'}
                aria-invalid={issue == null ? undefined : true}
                data-validation-severity={issue?.severity}
                title={issue?.message}
                oninput={(event) => {
                  values[field.key] = event.currentTarget.value
                  touched[field.key] = true
                }}
                onblur={() => {
                  touched[field.key] = true
                }}
              />
            {/if}
            {#if field.type === 'checkbox'}
              <input
                class="checkbox-input"
                class:read-only-control={isReadOnlyField(field)}
                type="checkbox"
                disabled={isDisabledCheckbox(field)}
                checked={values[field.key] === 'true'}
                onchange={(event) => {
                  values[field.key] = String(event.currentTarget.checked)
                  touched[field.key] = true
                }}
              />
            {/if}
            {#if field.type === 'literal'}
              {#if values[field.enabledWhen.key] !== field.enabledWhen.value}
                <span class="disabled-value">No default value</span>
              {:else if values[field.valueTypeKey] === 'boolean'}
                <select
                  value={values[field.key] ?? ''}
                  aria-invalid={issue == null ? undefined : true}
                  data-validation-severity={issue?.severity}
                  title={issue?.message}
                  onchange={(event) => {
                    values[field.key] = event.currentTarget.value
                    touched[field.key] = true
                  }}
                >
                  <option value=""></option>
                  <option value="false">false</option>
                  <option value="true">true</option>
                </select>
              {:else if values[field.valueTypeKey] === 'color'}
                <div class="color-literal-field">
                  <ColorSwatch
                    value={values[field.key] ?? ''}
                    onValueChange={(value) => {
                      values[field.key] = value
                      touched[field.key] = true
                    }}
                  />
                  <input
                    type="text"
                    value={values[field.key] ?? ''}
                    aria-invalid={issue == null ? undefined : true}
                    data-validation-severity={issue?.severity}
                    title={issue?.message}
                    oninput={(event) => {
                      values[field.key] = event.currentTarget.value
                      touched[field.key] = true
                    }}
                    onblur={() => {
                      touched[field.key] = true
                    }}
                  />
                </div>
              {:else}
                <input
                  type={values[field.valueTypeKey] === 'number' ? 'number' : 'text'}
                  value={values[field.key] ?? ''}
                  aria-invalid={issue == null ? undefined : true}
                  data-validation-severity={issue?.severity}
                  title={issue?.message}
                  oninput={(event) => {
                    values[field.key] = event.currentTarget.value
                    touched[field.key] = true
                  }}
                  onblur={() => {
                    touched[field.key] = true
                  }}
                />
              {/if}
            {/if}
          </label>
          {/if}
        </div>
      {/each}
    </div>
  </section>
{/if}

<style>
  .dialog-field-slot {
    display: contents;
  }

  .dialog-field-slot.inactive-tab-field {
    display: none;
  }

  .scrim {
    position: absolute;
    z-index: 30;
    inset: 0;
    background: rgba(18, 55, 64, 0.18);
  }

  .dialog {
    position: absolute;
    z-index: 31;
    top: 50%;
    left: 50%;
    display: flex;
    flex-direction: column;
    width: 720px;
    max-width: calc(100% - 48px);
    height: min(620px, calc(100% - 64px));
    border: 1px solid rgba(132, 198, 210, 0.78);
    border-radius: 8px;
    background: rgba(247, 252, 253, 0.96);
    box-shadow: 0 18px 42px rgba(18, 55, 64, 0.26);
    transform: translate(-50%, -50%);
    overflow: hidden;
  }

  .dialog.wide-dialog {
    width: min(1040px, calc(100% - 48px));
  }

  .dialog-header {
    display: flex;
    justify-content: center;
    gap: 10px;
    padding: 12px;
    border-bottom: 1px solid var(--mbc-color-border);
    background: rgba(234, 247, 250, 0.78);
  }

  button {
    min-width: 92px;
    height: 30px;
    padding: 0 16px;
    border: 1px solid var(--mbc-color-border-strong);
    border-radius: 8px;
    background: var(--mbc-color-surface-soft);
    color: #236f7a;
    font-size: 13px;
    font-weight: 700;
    cursor: default;
  }

  button:disabled {
    opacity: 0.45;
  }

  button:not(:disabled):hover {
    border-color: var(--mbc-color-primary);
    background: var(--mbc-color-primary-soft);
  }

  .dialog-body {
    display: grid;
    grid-auto-rows: min-content;
    gap: 18px;
    min-height: 0;
    padding: 22px 26px 28px;
    overflow: auto;
  }

  .dialog-body.contained-scroll {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    overflow: hidden;
  }

  .dialog-body.contained-scroll .contained-editor-field {
    flex: 1 1 0;
    grid-template-rows: min-content minmax(0, 1fr);
    min-height: 0;
    overflow: hidden;
  }

  .object-shape-field {
    min-height: 0;
  }

  .dialog-body.contained-scroll .log-overrides-field {
    grid-template-rows: minmax(0, 1fr);
  }

  .dialog-body.contained-scroll .signature-definition-field {
    grid-template-rows: minmax(0, 1fr);
    min-height: 0;
  }

  h2 {
    margin: 0;
    color: #2b4850;
    font-size: 18px;
    line-height: 1.3;
  }

  .field {
    display: grid;
    gap: 7px;
  }

  .field-heading {
    margin: 2px 0 -9px;
    color: #496970;
    font-size: 13px;
    font-weight: 600;
    line-height: 1.3;
  }

  .field-description {
    max-width: 680px;
    padding: 10px 12px;
    border-left: 3px solid #a3a3a3;
    background: #f3f3f3;
    color: #666666;
    font-size: 12px;
    line-height: 1.55;
  }

  .checkbox-field {
    grid-template-columns: 16px max-content;
    align-items: center;
    gap: 8px;
    width: fit-content;
  }

  .checkbox-field .field-label {
    grid-column: 2;
    grid-row: 1;
    white-space: nowrap;
  }

  .checkbox-field.disabled-checkbox-field .field-label {
    opacity: 0.45;
  }

  .checkbox-input {
    grid-column: 1;
    grid-row: 1;
    width: 16px;
    height: 16px;
    padding: 0;
  }

  .dialog-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding: 4px 0 0;
  }

  .dialog-tabs button {
    min-width: 86px;
    height: 30px;
    border-radius: 999px;
    background: rgba(244, 251, 252, 0.9);
    color: #496970;
  }

  .dialog-tabs button.active,
  .dialog-tabs button.active:hover {
    border-color: #55b7c5;
    background: #cceff4;
    color: #174d59;
  }

  .field-label {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: #496970;
    font-size: 13px;
    font-weight: 700;
  }

  input,
  select {
    height: 34px;
    padding: 0 10px;
    border: 1px solid #9acbd4;
    border-radius: 6px;
    background: #ffffff;
    color: #243f47;
    font: inherit;
    font-size: 14px;
    outline: none;
  }

  .field:has(.read-only-control) .field-label {
    color: #1976a2;
  }

  input.read-only-control,
  select.read-only-control:disabled {
    opacity: 1;
    border-color: #9acbd4;
    background: transparent;
    color: #1976a2;
    -webkit-text-fill-color: #1976a2;
    cursor: default;
  }

  input.read-only-control:focus,
  select.read-only-control:focus {
    outline: none;
  }

  input.checkbox-input.read-only-control:disabled {
    opacity: 1;
    accent-color: #1976a2;
  }

  select {
    appearance: none;
  }

  .id-width {
    width: min(100%, var(--mbc-width-id-field));
  }

  .suggested-text-width {
    display: block;
  }

  .tag-name-width {
    width: min(100%, var(--mbc-width-tag-name-field));
  }

  .mode-width {
    width: min(100%, var(--mbc-width-mode-field));
  }

  .value-type-width {
    width: min(100%, var(--mbc-width-value-type-field));
  }

  .array-depth-width {
    width: min(100%, var(--mbc-width-array-depth-field));
  }

  .literal-union-width {
    width: min(100%, var(--mbc-width-literal-union-field));
  }

  .select-with-detail {
    display: inline-grid;
    grid-template-columns: minmax(0, var(--mbc-width-id-field)) max-content;
    align-items: center;
    gap: var(--mbc-form-control-gap);
    width: fit-content;
    max-width: 100%;
  }

  .select-detail {
    color: #1976a2;
    font-size: 13px;
    font-weight: 800;
    white-space: nowrap;
    padding: 0 10px;
  }

  .disabled-value {
    display: flex;
    align-items: center;
    width: min(100%, var(--mbc-width-id-field));
    height: 34px;
    padding: 0 10px;
    border: 1px solid rgba(154, 203, 212, 0.58);
    border-radius: 6px;
    background: rgba(232, 242, 244, 0.75);
    color: #6d8990;
    font-size: 13px;
  }

  .color-literal-field {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr);
    gap: var(--mbc-form-control-gap);
    align-items: center;
    width: min(100%, var(--mbc-width-id-field));
    min-width: 0;
  }

  input:focus,
  select:focus {
    border-color: var(--mbc-color-primary);
    box-shadow: 0 0 0 3px rgba(78, 195, 211, 0.22);
  }

  option:disabled {
    color: #9c6d74;
    text-decoration: line-through;
  }

</style>
