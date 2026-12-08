import JSZip from 'jszip'
import { expect, it } from 'vitest'
import Asset from '@system/model/asset/asset'
import AssetContent from './asset-content'

it('keeps both revisions available for Undo and preserves nested files in an archive', async () => {
  const store: AssetContent.Store = new Map()
  const file = Asset.create('roles', 'file')
  file.content = await AssetContent.create('file', 'roles.json', new Map([
    ['roles.json', new TextEncoder().encode('{"role":"original"}')],
  ]), [], store)
  const replacement = await AssetContent.create('file', 'roles.json', new Map([
    ['roles.json', new TextEncoder().encode('{"role":"updated"}')],
  ]), [], store)
  expect(replacement.hash).not.toBe(file.content.hash)
  expect(new TextDecoder().decode(AssetContent.getFile(store, file.content.files[0]!))).toContain('original')

  const folder = Asset.create('dashboard', 'directory')
  folder.content = await AssetContent.create('directory', 'dist', new Map([
    ['js/app.js', new TextEncoder().encode('console.log(1)')],
    ['index.html', new TextEncoder().encode('<script src="js/app.js"></script>')],
  ]), ['js', 'empty'], store)
  const zip = new JSZip()
  AssetContent.write(zip, [file, folder], store)
  const reopened = await JSZip.loadAsync(await zip.generateAsync({ type: 'uint8array' }))
  const saved = await AssetContent.read(reopened, [file, folder])
  expect(reopened.files[`assets/${folder.assetId}/empty/`]?.dir).toBe(true)
  expect(new TextDecoder().decode(AssetContent.getFile(saved, folder.content.files[1]!))).toBe('console.log(1)')

  reopened.file(`assets/${folder.assetId}/js/app.js`, 'console.log(2)')
  const modified = await JSZip.loadAsync(await reopened.generateAsync({ type: 'uint8array' }))
  await expect(AssetContent.read(modified, [file, folder])).rejects.toThrow('does not match its saved hash')
})
