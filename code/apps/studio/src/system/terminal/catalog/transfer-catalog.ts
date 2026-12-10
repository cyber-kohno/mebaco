import { get } from 'svelte/store'
import { appAreaStore } from '@system/application/navigation'
import { developScreenStore } from '@system/workspace/screen'
import { exportCommonDeclare, importCommonDeclare } from '../../project/common-declare-file'
import { exportApp, importApp } from '../../project/app-transfer-file'
import { listTransferApps } from '../../project/app-transfer'
import type { CommandDefinition } from '../command-types'

const createTransferCatalog = (command: 'import' | 'export'): CommandDefinition => {
  const importing = command === 'import'
  const appUsage = importing ? 'import app' : 'export app <app-id>'
  const commonUsage = `${command} common-declare`
  const appDescription = importing ? 'Import an App from a .mbcexp file.' : 'Export an App and its dependencies.'
  const commonDescription = importing
    ? 'Import Common / Declares from a .mbc or .mbcexp file.'
    : 'Export Common / Declares to a .mbcexp file.'
  return {
    id: command,
    label: command,
    description: `${appUsage} | ${commonUsage}`,
    isAvailable: () => get(appAreaStore) === 'develop' && get(developScreenStore) === 'workspace',
    complete: (context, args, prefix) => {
      if (!importing && args[0] === 'app' && (args.length === 2 || (args.length === 1 && prefix === ''))) {
        return listTransferApps(context.rootNode).map((appId) => ({ label: appId, insertText: `export app ${appId}` }))
      }
      if (args.length > 1) return []
      return [
        { label: 'app', detail: appDescription, insertText: `${command} app${importing ? '' : ' '}` },
        { label: 'common-declare', detail: commonDescription, insertText: commonUsage },
      ]
    },
    execute: async (context, args) => {
      const action = importing ? 'Import' : 'Export'
      try {
        if (args[0] === 'app' && args.length === (importing ? 1 : 2)) {
          if (importing) {
            const result = await importApp()
            if (result == null) context.appendOutput('normal', 'Import cancelled.')
            else {
              const reused = result.reusedDependencyCount > 0 ? `, ${result.reusedDependencyCount} reused` : ''
              context.appendOutput('success', `Imported App '${result.appId}' (${result.appCount} App(s), ${result.dependencyCount} dependencies added${reused}).`)
            }
          } else {
            const result = await exportApp(args[1])
            if (result == null) context.appendOutput('normal', 'Export cancelled.')
            else context.appendOutput('success', `Exported App '${result.appId}' and its dependencies.`)
          }
          return
        }
        if (args.length !== 1 || args[0] !== 'common-declare') {
          context.appendOutput('warning', `Usage: ${appUsage} | ${commonUsage}`)
          return
        }
        const result = await (importing ? importCommonDeclare() : exportCommonDeclare())
        if (result.status === 'cancelled') context.appendOutput('normal', `${action} cancelled.`)
        else if (result.status === 'empty') context.appendOutput('normal', 'No Common / Declares definitions to transfer.')
        else {
          const noun = result.count === 1 ? 'definition' : 'definitions'
          context.appendOutput('success', `${action}ed ${result.count} Common / Declares ${noun}.`)
        }
      } catch (error) {
        context.appendOutput('danger', `${action} failed.\n${error instanceof Error ? error.message : String(error)}`)
      }
    },
  }
}

export default createTransferCatalog
