import { translate } from '@system/application/localization'
import NativeDialogController from '@system/ui/native-dialog-controller'
import TauriFileSystem from '@system/infra/tauri/filesystem'
import RuntimeLog from '../log/runtime-log'
import RuntimeError from './runtime-error'

export type RuntimeErrorLog = Readonly<{
  failure: RuntimeError.Failure
  entries: readonly RuntimeLog.Entry[]
  occurredAt: Date
}>

export const saveRuntimeErrorLog = async (report: RuntimeErrorLog, filePrefix = 'mebaco-runtime-log'): Promise<boolean> => {
  const path = await NativeDialogController.save({
    title: translate('runtime.error.saveLog'),
    defaultPath: `${filePrefix}-${report.occurredAt.toISOString().replace(/[:.]/g, '-')}.txt`,
    filters: [{ name: 'Text', extensions: ['txt'] }],
  })
  if (path == null) return false

  const lines = report.entries.map((entry) => (
    RuntimeLog.formatLine(entry.level, entry.nodeId, new Date(entry.time), entry.message)
  ))
  const { failure } = report
  lines.push(RuntimeLog.formatLine(
    'error', failure.nodeId, report.occurredAt, `${RuntimeError.title(failure)}: ${failure.message}`,
  ))
  await TauriFileSystem.writeBinaryFile(path, new TextEncoder().encode(`${lines.join('\n')}\n`))
  return true
}
