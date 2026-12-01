import type { CommandContext, CommandDefinition } from '../command-types'
import type { CommandInputSpec } from '../command-types'

export type LaunchArgumentSpec = CommandInputSpec & {
  id: string
  nullable: boolean
  defaultValue?: string
  defaultIsTypeDefault?: boolean
  literals?: readonly (string | number)[]
  structured: boolean
}

type Launcher = { launcherId: string; id: string; name: string }

const createRunCatalog = (options: {
  hasLaunchArguments: boolean
  hasStructuredArguments: boolean
  arguments: readonly LaunchArgumentSpec[]
  launchers: readonly Launcher[]
  configurationError?: string
}): CommandDefinition => ({
  id: 'run',
  label: 'run',
  description: 'Start preview for the selected App.',
  complete: (_context, args) => options.launchers.map((launcher) => ({
    label: launcher.id,
    detail: launcher.name,
    insertText: `run ${launcher.id}`,
  })),
  execute: (context: CommandContext, args) => {
    if (options.configurationError != null) {
      context.appendOutput('danger', `App configuration error: ${options.configurationError}`)
      return
    }
    const startPreview = async (...previewArgs: Parameters<CommandContext['openPreview']>) => {
      if (await context.openPreview(...previewArgs)) context.close()
    }
    const launcherDisplayId = args[0]?.trim()
    if (launcherDisplayId != null && launcherDisplayId.length > 0) {
      const launcher = options.launchers.find((candidate) => candidate.id === launcherDisplayId)
      if (launcher == null) {
        context.appendOutput('danger', `Launcher not found: ${launcherDisplayId}`)
        return
      }
      return startPreview(launcher.launcherId)
    }
    if (options.hasLaunchArguments) {
      const openLauncherChoice = () => context.requestChoice(
        'Select a launcher:',
        options.launchers.map((launcher) => ({
          id: launcher.launcherId,
          label: launcher.id,
          detail: launcher.name,
        })),
        (selectedLauncherId) => startPreview(selectedLauncherId),
      )

      if (options.hasStructuredArguments) {
        if (options.launchers.length > 0) {
          openLauncherChoice()
        } else {
          context.appendOutput('danger', 'Object or array launch arguments require a registered launcher.')
        }
        return
      }

      const requestDirectArguments = (index: number, values: Record<string, unknown>): void | Promise<void> => {
        const argument = options.arguments[index]
        if (argument == null) {
          return startPreview(undefined, values)
        }
        if (argument.defaultValue != null || argument.defaultIsTypeDefault === true) {
          if (argument.defaultIsTypeDefault === true && argument.structured) {
            return requestDirectArguments(index + 1, values)
          }
          const parsedDefault = argument.defaultIsTypeDefault === true
            ? parseTypeDefaultValue(argument)
            : parseArgumentValue(argument, argument.defaultValue ?? '', true)
          if (!parsedDefault.ok) {
            context.appendOutput('danger', parsedDefault.message)
            return
          }
          return requestDirectArguments(index + 1, { ...values, [argument.id]: parsedDefault.value })
        }
        context.requestInput(
          `Enter ${argument.id} (${argument.kind})${argument.nullable ? ' (optional)' : ''}:`,
          { kind: argument.kind, placeholder: argument.literals?.join(' | ') },
          (rawValue) => {
            const parsed = parseArgumentValue(argument, rawValue)
            if (!parsed.ok) {
              context.appendOutput('danger', parsed.message)
              requestDirectArguments(index, values)
              return
            }
            return requestDirectArguments(index + 1, { ...values, [argument.id]: parsed.value })
          },
        )
      }

      if (options.launchers.length > 0) {
        context.requestChoice(
          'How should this App be started?',
          [
            { id: 'launcher', label: 'Use registered launcher' },
            { id: 'direct', label: 'Enter arguments directly' },
          ],
          (mode) => {
            if (mode === 'launcher') {
              context.appendOutput('normal', 'Selected: Use registered launcher')
              openLauncherChoice()
              return
            }
            context.appendOutput('normal', 'Selected: Enter arguments directly')
            return requestDirectArguments(0, {})
          },
        )
      } else {
        return requestDirectArguments(0, {})
      }
      return
    }
    return startPreview()
  },
})

const parseTypeDefaultValue = (
  argument: LaunchArgumentSpec,
): { ok: true; value: unknown } | { ok: false; message: string } => {
  if (argument.kind === 'boolean') return { ok: true, value: false }
  const rawValue = argument.literals?.[0]?.toString() ?? (argument.kind === 'number' ? '0' : '')
  return parseArgumentValue(argument, rawValue, true)
}

const parseArgumentValue = (
  argument: LaunchArgumentSpec,
  rawValue: string,
  isDefault = false,
): { ok: true; value: unknown } | { ok: false; message: string } => {
  const value = rawValue.trim()
  if (isDefault && argument.kind === 'string') {
    if (argument.literals != null && !argument.literals.some((literal) => literal === rawValue)) {
      return { ok: false, message: `${argument.id} must be one of: ${argument.literals.join(', ')}.` }
    }
    return { ok: true, value: rawValue }
  }
  if (value.length === 0 && argument.nullable) return { ok: true, value: null }
  if (value.length === 0) return { ok: false, message: `${argument.id} is required.` }

  let parsed: string | number | boolean
  if (argument.kind === 'number') {
    parsed = Number(value)
    if (!Number.isFinite(parsed)) return { ok: false, message: `${argument.id} must be a number.` }
  } else if (argument.kind === 'boolean') {
    if (value !== 'true' && value !== 'false') return { ok: false, message: `${argument.id} must be true or false.` }
    parsed = value === 'true'
  } else {
    parsed = rawValue
  }

  if (argument.literals != null && !argument.literals.some((literal) => literal === parsed)) {
    return { ok: false, message: `${argument.id} must be one of: ${argument.literals.join(', ')}.` }
  }
  return { ok: true, value: parsed }
}

export default createRunCatalog
