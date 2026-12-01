import { get } from 'svelte/store'
import { translate } from '@system/application/localization'
import { confirmDialogStore, type ConfirmChoice, type ConfirmDialogValue } from './confirm-dialog-state'
namespace ConfirmDialogController {
  const show = (value: ConfirmDialogValue) => {
    get(confirmDialogStore)?.onDismiss()
    confirmDialogStore.set(value)
  }

  export const open = (options: { tone?: 'normal' | 'warning' | 'danger'; title?: string; message: string | string[]; choices?: ConfirmChoice[] }): Promise<boolean> => new Promise((resolve) => {
    const choices = [...(options.choices ?? [{ label: translate('common.action.ok'), role: 'proceed' as const }])]
    if (!choices.some((choice) => choice.role === 'cancel')) {
      choices.unshift({ label: translate('common.action.cancel'), role: 'cancel' })
    }
    show({
      tone: options.tone ?? 'normal',
      title: options.title,
      message: typeof options.message === 'string' ? [options.message] : options.message,
      choices: choices.map((choice) => ({ ...choice, callback: async () => {
        resolve(choice.role === 'proceed')
        await choice.callback?.()
      } })),
      focus: 0,
      onDismiss: () => resolve(false),
    })
  })
  export const openNotice = (options: { tone?: 'normal' | 'warning' | 'danger'; title?: string; message: string | string[] }): Promise<void> => new Promise((resolve) => {
    show({
      tone: options.tone ?? 'normal',
      title: options.title,
      message: typeof options.message === 'string' ? [options.message] : options.message,
      choices: [{
        label: translate('common.action.ok'),
        role: 'proceed',
        callback: () => resolve(),
      }],
      focus: 0,
      onDismiss: resolve,
    })
  })
  export const clear = () => {
    const value = get(confirmDialogStore)
    confirmDialogStore.set(null)
    value?.onDismiss()
  }
  export const move = (direction: -1 | 1) => { const value = get(confirmDialogStore); if (value == null) return; confirmDialogStore.set({ ...value, focus: Math.max(0, Math.min(value.choices.length - 1, value.focus + direction)) }) }
  export const apply = async () => {
    const value = get(confirmDialogStore)
    const choice = value?.choices[value.focus]
    if (choice == null) return
    confirmDialogStore.set(null)
    await choice.callback?.()
  }
}
export default ConfirmDialogController
