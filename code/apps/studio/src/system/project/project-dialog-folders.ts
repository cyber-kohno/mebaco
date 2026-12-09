type DialogPurpose = 'project' | 'export'

const storageKey = (purpose: DialogPurpose): string => `mebaco.dialog-folder.${purpose}`

export const getDialogDefaultPath = (purpose: DialogPurpose, fileName?: string): string | undefined => {
  try {
    const folder = globalThis.localStorage?.getItem(storageKey(purpose))
    if (folder) return `${folder}${fileName ?? ''}`
  } catch {
    // Keep the dialog usable when WebView storage is unavailable.
  }
  return fileName
}

export const rememberDialogFolder = (purpose: DialogPurpose, filePath: string): void => {
  const separator = filePath.startsWith('/')
    ? filePath.lastIndexOf('/')
    : Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'))
  if (separator < 0) return

  try {
    // Keep the trailing separator so drive roots and UNC paths can be used directly.
    globalThis.localStorage?.setItem(storageKey(purpose), filePath.slice(0, separator + 1))
  } catch {
    // Folder history must not affect the result of opening or saving a file.
  }
}
