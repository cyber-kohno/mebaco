import type { CommandContext, CommandDefinition } from '../command-types'
import type Bundle from '@system/model/release/bundle'
import { ReleasePackage } from '@system/project/release/package'
import { get } from 'svelte/store'
import { developScreenStore } from '@system/workspace/screen'
import { appAreaStore } from '@system/application/navigation'
import ProjectSession from '../../project/project-session-store'
import { getIconAssets } from '../../project/release/release-icon'

const parseOptions = (args: readonly string[], completing = false) => {
  let executable = false
  let directLaunch = false
  let iconId: string | undefined
  let needsIconId = false
  for (const arg of args) {
    if (needsIconId) {
      if (arg.trim() === '' || arg.startsWith('--')) return { error: '--icon requires an Asset ID.' } as const
      iconId = arg
      needsIconId = false
    } else if (arg === '--exe' && !executable) {
      executable = true
    } else if (arg === '--direct-launch' && !directLaunch) {
      directLaunch = true
    } else if (arg === '--icon' && iconId == null) {
      needsIconId = true
    } else {
      return { error: `Unknown or repeated release option: ${arg}` } as const
    }
  }
  if (!completing) {
    if (needsIconId) return { error: '--icon requires an Asset ID.' } as const
    if (iconId != null && !executable) return { error: '--icon requires --exe.' } as const
    if (directLaunch && !executable) return { error: '--direct-launch requires --exe.' } as const
  }
  return { executable, directLaunch, iconId, needsIconId } as const
}

const collectBundles = (
  context: CommandContext,
): Bundle.Element[] => {
  const result: Bundle.Element[] = []
  const visit = (node: CommandContext['rootNode']) => {
    if (node.element.kind === 'bundle') result.push(node.element)
    node.children.forEach(visit)
  }
  visit(context.rootNode)
  return result
}

const createReleaseCatalog = (): CommandDefinition => ({
  id: 'release',
  label: 'release',
  description: 'Export a Bundle as an application package or a Windows executable.',
  isAvailable: () => (
    get(appAreaStore) === 'develop'
    && get(developScreenStore) === 'workspace'
  ),
  complete: (context, args, prefix = '') => {
    const bundles = collectBundles(context)
    const entered = prefix === '' ? args : args.slice(0, -1)
    const [bundleId, ...flags] = entered
    if (bundles.some((bundle) => bundle.id === bundleId)) {
      const options = parseOptions(flags, true)
      if ('error' in options) return []
      const input = ['release', bundleId, ...flags].join(' ')
      if (options.needsIconId) {
        return getIconAssets(context.rootNode).map(({ element }) => ({
          label: element.id,
          detail: element.content?.name,
          insertText: `${input} ${element.id}`,
        }))
      }
      if (!options.executable) return [{ label: '--exe', detail: 'Windows x64 executable', insertText: `${input} --exe` }]
      const candidates = []
      if (options.iconId == null) {
        candidates.push({ label: '--icon', detail: 'Executable icon Asset ID', insertText: `${input} --icon ` })
      }
      if (!options.directLaunch) {
        candidates.push({ label: '--direct-launch', detail: 'Open the only Launcher on startup', insertText: `${input} --direct-launch` })
      }
      return candidates
    }
    if (entered.length > 0) return []
    return bundles.map((bundle) => ({
      label: bundle.id,
      detail: `${bundle.launcherIds.length} Launcher${bundle.launcherIds.length === 1 ? '' : 's'}`,
      insertText: `release ${bundle.id}`,
    }))
  },
  execute: async (context, args) => {
    if (!args[0]?.trim() || args[0].startsWith('--')) {
      context.appendOutput('warning', 'Usage: release <bundle-id> [--exe [--icon <asset-id>] [--direct-launch]]')
      return
    }
    const options = parseOptions(args.slice(1))
    if (options.error != null) {
      context.appendOutput('warning', options.error)
      return
    }
    const { executable, directLaunch, iconId } = options
    const bundleId = args[0].trim()
    const bundle = collectBundles(context).find((candidate) => candidate.id === bundleId)
    if (bundle == null) {
      context.appendOutput('danger', `Bundle not found: ${bundleId}`)
      return
    }

    const projectSession = get(ProjectSession.store)
    if (projectSession.path == null) {
      context.appendOutput(
        'danger',
        'Project has not been saved. Save the project after building before releasing.',
      )
      return
    }
    if (projectSession.isDirty) {
      context.appendOutput(
        'danger',
        'Project has unsaved changes. Save the project after building before releasing.',
      )
      return
    }

    context.appendOutput('normal', `Validating Bundle '${bundle.id}'...`)
    try {
      const result = executable
        ? await ReleasePackage.save(context.rootNode, bundle, 'exe', { iconId, directLaunch })
        : await ReleasePackage.save(context.rootNode, bundle)
      if (result.status === 'cancelled') {
        context.appendOutput('normal', 'Release cancelled.')
        return
      }
      if (result.status === 'invalid') {
        result.errors.forEach((error) => context.appendOutput('danger', error))
        context.appendOutput('danger', `Release failed with ${result.errors.length} error${result.errors.length === 1 ? '' : 's'}.`)
        return
      }
      const label = executable ? 'Windows executable' : 'Release package'
      context.appendOutput('success', `${label} saved as ${result.fileName}.`)
    } catch (error) {
      context.appendOutput(
        'danger',
        error instanceof Error ? `Release failed: ${error.message}` : 'Release failed.',
      )
    }
  },
})

export default createReleaseCatalog
