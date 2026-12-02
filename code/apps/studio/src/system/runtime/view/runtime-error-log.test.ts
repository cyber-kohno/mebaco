import { beforeEach, expect, it, vi } from 'vitest'
import NativeDialogController from '@system/ui/native-dialog-controller'
import TauriFileSystem from '@system/infra/tauri/filesystem'
import { saveRuntimeErrorLog, type RuntimeErrorLog } from './runtime-error-log'

vi.mock('@system/ui/native-dialog-controller', () => ({ default: { save: vi.fn() } }))
vi.mock('@system/infra/tauri/filesystem', () => ({ default: { writeBinaryFile: vi.fn() } }))

const choosePath = vi.mocked(NativeDialogController.save)
const write = vi.mocked(TauriFileSystem.writeBinaryFile)
const report: RuntimeErrorLog = {
  entries: [{
    id: 1, level: 'info', nodeId: 42, time: new Date(2026, 11, 2, 14, 30, 1, 125).getTime(),
    message: '読み込みを開始しました',
  }],
  occurredAt: new Date(2026, 11, 2, 14, 30, 2, 418),
  failure: { category: 'unexpected', message: 'Customer ID is missing', nodeId: 57 },
}

beforeEach(() => vi.resetAllMocks())

it('saves an UTF-8 copy of the history and the final error in the original format', async () => {
  choosePath.mockResolvedValueOnce('C:/test/runtime.txt')
  expect(await saveRuntimeErrorLog(report)).toBe(true)
  expect(choosePath).toHaveBeenCalledWith(expect.objectContaining({ defaultPath: expect.stringMatching(/\.txt$/) }))
  const [path, bytes] = write.mock.calls[0]
  expect(path).toBe('C:/test/runtime.txt')
  expect(new TextDecoder().decode(bytes)).toBe(
    '2026-12-02 14:30:01.125 [INFO] <node-42> 読み込みを開始しました\n'
    + '2026-12-02 14:30:02.418 [ERROR] <node-57> Unexpected runtime error: Customer ID is missing\n',
  )
})

it('can save an error with no history or known node and skips a cancelled save', async () => {
  const empty: RuntimeErrorLog = { ...report, entries: [], failure: { category: 'assert', message: 'Invalid state' } }
  choosePath.mockResolvedValueOnce(null)
  expect(await saveRuntimeErrorLog(empty)).toBe(false)
  expect(write).not.toHaveBeenCalled()

  choosePath.mockResolvedValueOnce('C:/test/runtime.txt')
  expect(await saveRuntimeErrorLog(empty)).toBe(true)
  expect(new TextDecoder().decode(write.mock.calls[0][1])).toBe(
    '2026-12-02 14:30:02.418 [ERROR] Implementation assertion failed: Invalid state\n',
  )
})
