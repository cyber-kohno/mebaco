<script lang="ts">
  import { confirmDialogStore } from './confirm-dialog-state'
  import ConfirmDialogController from './confirm-dialog-controller'
  import { translatorStore } from '@system/application/localization'
  const select = (index: number) => { confirmDialogStore.update((value) => value == null ? value : ({ ...value, focus: index })); ConfirmDialogController.apply() }

  const messageId = $props.id()
  let dialog = $state<HTMLElement>()
  $effect(() => {
    if (dialog == null) return
    const previousFocus = document.activeElement
    dialog.querySelector('button')?.focus()
    return () => {
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus()
    }
  })

  const handleKeydown = (event: KeyboardEvent) => {
    event.stopPropagation()
    if (event.key === 'Escape') {
      event.preventDefault()
      ConfirmDialogController.clear()
      return
    }
    if (event.key !== 'Tab') return
    const buttons = dialog?.querySelectorAll('button')
    if (buttons == null || buttons.length === 0) return
    const first = buttons[0]
    const last = buttons[buttons.length - 1]
    if (document.activeElement !== (event.shiftKey ? first : last)) return
    event.preventDefault()
    const next = event.shiftKey ? last : first
    next.focus()
  }
</script>
{#if $confirmDialogStore != null}
  <div class="overlay" role="presentation" onclick={(event) => { if (event.target === event.currentTarget) ConfirmDialogController.clear() }} onkeydown={handleKeydown}>
    <div bind:this={dialog} class="dialog" data-tone={$confirmDialogStore.tone} role="alertdialog" aria-modal="true" aria-label={$confirmDialogStore.title ?? $translatorStore('common.dialog.confirmation')} aria-describedby={messageId}>
      {#if $confirmDialogStore.title}<h2>{$confirmDialogStore.title}</h2>{/if}
      <div class="message" id={messageId}>{#each $confirmDialogStore.message as line}<div>{line}</div>{/each}</div>
      <div class="choices">{#each $confirmDialogStore.choices as choice, index}<button class:focused={index === $confirmDialogStore.focus} data-role={choice.role ?? 'neutral'} type="button" onclick={() => select(index)}>{choice.label}</button>{/each}</div>
    </div>
  </div>
{/if}
<style>
  .overlay { position: fixed; z-index: 12100; inset: 0; display: grid; place-items: center; background: rgba(18,55,64,.28); }
  .dialog { width: min(520px, calc(100vw - 32px)); padding: 20px; border: 1px solid var(--mbc-color-border-strong); border-radius: 9px; background: var(--mbc-color-surface); color: var(--mbc-color-text); font-size: 14px; line-height: 1.4; box-shadow: 0 18px 42px rgba(18,55,64,.3); }
  .dialog[data-tone='danger'] { border-color: #d58e8e; }
  .dialog[data-tone='warning'] { border-color: #d58b4a; }
  h2 { margin: 0 0 12px; font-size: 18px; } .message { max-height: 55vh; overflow: auto; overflow-wrap: anywhere; font-size: 14px; line-height: 1.6; }
  .choices { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; } button { min-width: 78px; padding: 7px 12px; border: 1px solid var(--mbc-color-border-strong); border-radius: 6px; background: var(--mbc-color-surface-soft); color: var(--mbc-color-text); font-family: inherit; font-size: 13px; line-height: 1.4; font-weight: 700; } button.focused, button:hover { border-color: var(--mbc-color-primary); background: var(--mbc-color-primary-soft); }
</style>
