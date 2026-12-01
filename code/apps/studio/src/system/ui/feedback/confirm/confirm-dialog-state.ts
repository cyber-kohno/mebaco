import { writable } from 'svelte/store'
export type ConfirmChoice = { label: string; role?: 'proceed' | 'cancel' | 'neutral'; callback?: () => void | Promise<void> }
export type ConfirmDialogValue = { tone: 'normal' | 'warning' | 'danger'; title?: string; message: string[]; choices: ConfirmChoice[]; focus: number; onDismiss: () => void }
export const confirmDialogStore = writable<ConfirmDialogValue | null>(null)
