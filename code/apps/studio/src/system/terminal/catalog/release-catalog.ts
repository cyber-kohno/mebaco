import type { CommandContext, CommandDefinition } from '../command-types'
import type Bundle from '@system/model/release/bundle'
import { ReleasePackage } from '@system/project/release/package'
import { get } from 'svelte/store'
import { developScreenStore } from '@system/workspace/screen'
import { appAreaStore } from '@system/application/navigation'
import ProjectSession from '../../project/project-session-store'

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
  complete: (context, args) => {
    const bundles = collectBundles(context)
    const bundleId = args[0]
    if (bundles.some((bundle) => bundle.id === bundleId) && args.length <= 2) {
      return [{ label: '--exe', detail: 'Windows x64 executable', insertText: `release ${bundleId} --exe` }]
    }
    if (args.length > 1) return []
    return bundles.map((bundle) => ({
      label: bundle.id,
      detail: `${bundle.launcherIds.length} Launcher${bundle.launcherIds.length === 1 ? '' : 's'}`,
      insertText: `release ${bundle.id}`,
    }))
  },
  execute: async (context, args) => {
    const executable = args.length === 2 && args[1] === '--exe'
    if ((args.length !== 1 && !executable) || !args[0]?.trim() || args[0].startsWith('--')) {
      context.appendOutput('warning', 'Usage: release <bundle-id> [--exe]')
      return
    }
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
        ? await ReleasePackage.save(context.rootNode, bundle, 'exe')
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
