import { get } from 'svelte/store'
import { appAreaStore } from '@system/application/navigation'
import { developScreenStore } from '@system/workspace/screen'
import { exportCommonDeclare, importCommonDeclare } from '../../project/common-declare-file'
import type { CommandDefinition } from '../command-types'

const createCommonDeclareCatalog = (command: 'import' | 'export'): CommandDefinition => {
  const target = 'common-declare'
  const usage = `${command} ${target}`
  const importing = command === 'import'
  const description = importing
    ? 'Import Common / Declares from a .mbc or .mbcdcl file.'
    : 'Export Common / Declares to a .mbcdcl file.'
  return {
    id: command,
    label: command,
    description,
    isAvailable: () => get(appAreaStore) === 'develop' && get(developScreenStore) === 'workspace',
    complete: (_context, args) => args.length <= 1 ? [{ label: target, detail: description, insertText: usage }] : [],
    execute: async (context, args) => {
      if (args.length !== 1 || args[0] !== target) {
        context.appendOutput('warning', `Usage: ${usage}`)
        return
      }
      const action = importing ? 'Import' : 'Export'
      try {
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

export default createCommonDeclareCatalog
