import JSZip from 'jszip'
import { invoke } from '@tauri-apps/api/core'
import type TreeNode from '@system/model/tree/tree-node'
import type Bundle from '@system/model/release/bundle'
import ReleaseBundle from './release-bundle'
import { ExpressionSourceCatalog } from '@system/model/validation/expression/source-catalog'
import { ExpressionVerificationRunner } from '@system/application/validation/expression'
import { API_GEN, APP_VERSION, SCHEMA_GEN } from '../../version'
import NativeDialogController from '../../ui/native-dialog-controller'
import { getDialogDefaultPath, rememberDialogFolder } from '../project-dialog-folders'
import TauriFileSystem from '../../infra/tauri/filesystem'
import ReleaseContentHash from './release-content-hash'
import AssetImportCatalog from '@system/model/app/import/asset-import-catalog'
import AssetContent from '../asset-content'
import { prepareReleaseIcon } from './release-icon'

namespace ReleasePackage {
  export type SaveResult =
    | { status: 'saved'; fileName: string }
    | { status: 'cancelled' }
    | { status: 'invalid'; errors: readonly string[] }

  export type Manifest = {
    format: 'mebaco-app'
    formatVersion: 1
    appVersion: string
    schemaGen: number
    apiGen: number
    createdAt: string
    startup?: 'direct-launch'
    bundle: {
      bundleId: string
      id: string
      name?: string
      generation: number
      contentHash: string
      builtAt: string
      launcherCount: number
      appCount: number
      resourceCount: number
    }
  }

  export type ModuleJson = {
    bundle: {
      bundleId: string
      id: string
      launcherIds: readonly string[]
    }
    launchers: readonly ReleaseBundle.LauncherNode['element'][]
    apps: readonly TreeNode.Node[]
    common: TreeNode.Node | null
    resources: readonly ReleaseBundle.ResourceNode['element'][]
  }

  const ensureExtension = (path: string): string => (
    path.toLowerCase().endsWith('.mbcapp') ? path : `${path}.mbcapp`
  )

  const fileNameFromPath = (path: string): string => (
    path.replaceAll('\\', '/').split('/').at(-1) ?? path
  )

  const collectActiveNodes = (
    roots: readonly TreeNode.Node[],
  ): TreeNode.Node[] => {
    const result: TreeNode.Node[] = []
    const seen = new Set<number>()
    const visit = (node: TreeNode.Node) => {
      if (node.disabled || seen.has(node.id)) return
      seen.add(node.id)
      result.push(node)
      node.children.forEach(visit)
    }
    roots.forEach(visit)
    return result
  }

  const getCommonModule = (rootNode: TreeNode.Node, analysis: ReleaseBundle.Analysis): TreeNode.Node | null => {
    const common = rootNode.children.find((node) => node.element.kind === 'common')
    if (common == null) return null
    const imported = new Set(analysis.apps.flatMap(AssetImportCatalog.getIds))
    return {
      ...common,
      children: common.children.flatMap((node) => {
        if (node.element.kind === 'resources') return []
        if (node.element.kind !== 'assets') return [node]
        return [{ ...node, children: node.children.filter(({ element }) => element.kind === 'asset' && imported.has(element.assetId)) }]
      }),
    }
  }

  const verifyExpressions = async (
    rootNode: TreeNode.Node,
    analysis: ReleaseBundle.Analysis,
  ): Promise<string[]> => {
    const common = rootNode.children.find((node) => node.element.kind === 'common')
    const nodes = collectActiveNodes([
      ...analysis.apps,
      ...(common == null ? [] : [common]),
    ])
    const errors: string[] = []

    for (const node of nodes) {
      if (!ExpressionSourceCatalog.isVerificationCandidate(rootNode, node)) continue
      const result = await ExpressionVerificationRunner.verify(rootNode, node)
      if (result?.status !== 'error') continue
      const detail = result.messages.join(' ')
      errors.push(`node-${node.id} ${node.element.kind}: ${detail || 'Expression verification failed.'}`)
    }
    return errors
  }

  export const createRevisionCandidate = async (
    rootNode: TreeNode.Node,
    bundle: Bundle.Element,
  ): Promise<{
    analysis: ReleaseBundle.Analysis
    moduleJson: ModuleJson
    contentHash: string
  } | { errors: readonly string[] }> => {
    const analysis = ReleaseBundle.analyze(rootNode, bundle.launcherIds)
    if (analysis.errors.length > 0) return { errors: analysis.errors }

    const expressionErrors = await verifyExpressions(rootNode, analysis)
    if (expressionErrors.length > 0) return { errors: expressionErrors }

    const moduleJson: ModuleJson = {
      bundle: {
        bundleId: bundle.bundleId,
        id: bundle.id,
        launcherIds: bundle.launcherIds,
      },
      launchers: analysis.launchers.map((node) => node.element),
      apps: analysis.apps,
      common: getCommonModule(rootNode, analysis),
      resources: analysis.resources.map((node) => node.element),
    }
    return { analysis, moduleJson, contentHash: await ReleaseContentHash.create(moduleJson) }
  }

  export const createArchive = async (
    rootNode: TreeNode.Node,
    bundle: Bundle.Element,
    directLaunch = false,
  ): Promise<{ bytes: Uint8Array; analysis: ReleaseBundle.Analysis } | { errors: readonly string[] }> => {
    const candidate = await createRevisionCandidate(rootNode, bundle)
    if ('errors' in candidate) return candidate
    if (bundle.revision == null) {
      return { errors: [`Bundle '${bundle.id}' has not been built. Run 'build ${bundle.id}' before releasing.`] }
    }
    if (candidate.contentHash !== bundle.revision.contentHash) {
      return { errors: [`Bundle '${bundle.id}' has changed since Revision ${bundle.revision.generation} was built. Run 'build ${bundle.id}' before releasing.`] }
    }
    if (directLaunch) {
      const error = ReleaseBundle.getDirectLaunchError(candidate.analysis.launchers.length, candidate.analysis.resources.length)
      if (error != null) return { errors: [error] }
    }
    const name = bundle.name?.trim()
    const manifest: Manifest = {
      format: 'mebaco-app',
      formatVersion: 1,
      appVersion: APP_VERSION,
      schemaGen: SCHEMA_GEN,
      apiGen: API_GEN,
      createdAt: new Date().toISOString(),
      ...(directLaunch ? { startup: 'direct-launch' } : {}),
      bundle: {
        bundleId: bundle.bundleId,
        id: bundle.id,
        ...(name ? { name } : {}),
        generation: bundle.revision.generation,
        contentHash: bundle.revision.contentHash,
        builtAt: bundle.revision.builtAt,
        launcherCount: candidate.analysis.launchers.length,
        appCount: candidate.analysis.apps.length,
        resourceCount: candidate.analysis.resources.length,
      },
    }
    const zip = new JSZip()
    zip.file('manifest.json', JSON.stringify(manifest, null, 2))
    zip.file('module.json', JSON.stringify(candidate.moduleJson, null, 2))
    const packagedRoot = { ...rootNode, children: candidate.moduleJson.common == null ? [] : [candidate.moduleJson.common] }
    AssetContent.write(zip, AssetImportCatalog.collect(packagedRoot).map(({ element }) => element), AssetContent.project())
    const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
    return { bytes, analysis: candidate.analysis }
  }

  export const save = async (
    rootNode: TreeNode.Node,
    bundle: Bundle.Element,
    format: 'package' | 'exe' = 'package',
    { iconId, directLaunch = false }: { iconId?: string; directLaunch?: boolean } = {},
  ): Promise<SaveResult> => {
    if (format !== 'exe' && (iconId != null || directLaunch)) {
      return { status: 'invalid', errors: [`${directLaunch ? '--direct-launch' : '--icon'} requires --exe.`] }
    }
    const archive = await createArchive(rootNode, bundle, directLaunch)
    if ('errors' in archive) return { status: 'invalid', errors: archive.errors }

    let icon: Uint8Array | undefined
    if (iconId != null) {
      try {
        icon = await prepareReleaseIcon(rootNode, iconId)
      } catch (error) {
        return {
          status: 'invalid',
          errors: [`Icon Asset '${iconId}': ${error instanceof Error ? error.message : String(error)}`],
        }
      }
    }

    const extension = format === 'exe' ? 'exe' : 'mbcapp'
    const label = format === 'exe' ? 'Windows Executable' : 'Mebaco Application Package'
    const selectedPath = await NativeDialogController.save({
      title: `Save ${label} — ${bundle.id}`,
      defaultPath: getDialogDefaultPath('export', `${bundle.id}.${extension}`),
      filters: [{ name: label, extensions: [extension] }],
    })
    if (selectedPath == null) return { status: 'cancelled' }

    if (format === 'exe') {
      let bytes = archive.bytes
      if (icon != null) {
        bytes = new Uint8Array(archive.bytes.length + icon.length)
        bytes.set(archive.bytes)
        bytes.set(icon, archive.bytes.length)
      }
      const fileName = await invoke<string>('bundle_executable_save', bytes, {
        headers: {
          'bundle-id': bundle.bundleId,
          'bundle-output-path': encodeURIComponent(selectedPath),
          ...(icon == null ? {} : { 'bundle-icon-length': String(icon.length) }),
        },
      })
      rememberDialogFolder('export', selectedPath)
      return { status: 'saved', fileName }
    }

    const targetPath = ensureExtension(selectedPath)
    await TauriFileSystem.writeBinaryFile(targetPath, archive.bytes)
    rememberDialogFolder('export', targetPath)
    return { status: 'saved', fileName: fileNameFromPath(targetPath) }
  }
}

export default ReleasePackage
