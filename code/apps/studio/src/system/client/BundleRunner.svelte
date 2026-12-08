<script lang="ts">
  import { onMount, setContext } from 'svelte'
  import { invoke } from '@tauri-apps/api/core'
  import { getCurrentWindow } from '@tauri-apps/api/window'
  import LaunchSetup from './screen/LaunchSetup.svelte'
  import ClientPackage from './client-package'
  import ClientLauncher from './client-launcher'
  import ClientLaunchShortcutController from './client-launch-shortcut-controller'
  import RuntimeSessionStore from '../runtime/runtime-session-store'
  import ApplicationRuntimeScreen from '../runtime/view/ApplicationRuntimeScreen.svelte'
  import NativeDialogController from '../ui/native-dialog-controller'
  import { ToastLayer } from '../ui/feedback/toast/layer'

  type Profile = {
    bundleId: string
    dataFolder: string
    resourcePaths: Record<string, string>
  }
  type ShortcutLaunch = { bundleId: string; launcherId: string }

  setContext('standalone-bundle', true)
  const runtimeSession = RuntimeSessionStore.store
  let installedPackage = $state.raw<ClientPackage.Installed | null>(null)
  const directLaunch = $derived(installedPackage?.manifest.startup === 'direct-launch')
  let startupError = $state('')
  let shortcutError = $state('')
  let initialLauncherId = $state<string | null>(null)
  let writeError = $state('')
  let folderError = $state('')
  let dataFolder = $state('')
  let choosing = $state(false)
  let pendingWrite = Promise.resolve()
  let profileRequest = 0

  const load = async () => {
    try {
      const [archive, profile] = await Promise.all([
        invoke<ArrayBuffer>('bundle_archive'),
        invoke<Profile>('bundle_profile'),
      ])
      const parsed = await ClientPackage.parse('application.mbcapp', archive)
      const manifest = parsed.manifest
      if (profile.bundleId !== manifest.bundle.bundleId) {
        throw new Error('The application data does not match the embedded Bundle.')
      }
      const displayName = manifest.bundle.name?.trim() || manifest.bundle.id
      await getCurrentWindow().setTitle(displayName)
      dataFolder = profile.dataFolder
      const loaded: ClientPackage.Installed = {
        ...parsed,
        installationId: profile.bundleId,
        displayName,
        installedAt: manifest.createdAt,
        updatedAt: manifest.createdAt,
        resourcePaths: profile.resourcePaths,
      }
      if (manifest.startup === 'direct-launch') {
        const result = await ClientLauncher.openDirect(loaded)
        if (result.status === 'invalid') throw new Error(result.message)
        installedPackage = loaded
        return
      }
      const shortcut = await invoke<ShortcutLaunch | null>('bundle_startup_launch')
      if (shortcut != null) {
        if (shortcut.bundleId !== profile.bundleId) {
          shortcutError = 'This shortcut belongs to a different application.'
        } else {
          initialLauncherId = shortcut.launcherId
          try {
            const result = await ClientLauncher.open(loaded, shortcut.launcherId)
            if (result.status === 'invalid') shortcutError = result.message
          } catch (error) {
            shortcutError = error instanceof Error ? error.message : String(error)
          }
        }
      }
      installedPackage = loaded
    } catch (error) {
      startupError = error instanceof Error ? error.message : String(error)
    }
  }

  onMount(() => { void load() })

  const refreshProfile = async () => {
    const request = ++profileRequest
    const write = pendingWrite
    await write
    const profile = await invoke<Profile>('bundle_profile')
    if (request !== profileRequest || write !== pendingWrite || installedPackage?.installationId !== profile.bundleId) return
    dataFolder = profile.dataFolder
    installedPackage = { ...installedPackage, resourcePaths: profile.resourcePaths }
  }

  const refreshOnFocus = () => {
    if (installedPackage == null || directLaunch || choosing) return
    void refreshProfile().catch((error) => {
      if (!writeError) folderError = String(error)
    })
  }

  const saveShortcut = async (launcherId: string): Promise<'saved' | 'cancelled'> => {
    if (installedPackage == null) return 'cancelled'
    await refreshProfile()
    return ClientLaunchShortcutController.create(installedPackage, launcherId, 'standalone')
  }

  const beforeLaunch = async () => {
    await refreshProfile()
    shortcutError = ''
  }

  const setResourcePath = (resourceId: string, path: string) => {
    if (installedPackage == null) return
    const resourcePaths = { ...installedPackage.resourcePaths, [resourceId]: path }
    installedPackage = { ...installedPackage, resourcePaths }
    pendingWrite = pendingWrite.catch(() => undefined).then(() => (
      invoke<void>('bundle_save_resource_path', { resourceId, path })
    ))
    void pendingWrite.then(
      () => { writeError = '' },
      (error) => { writeError = `Could not save resource paths. ${String(error)}` },
    )
  }

  const changeDataFolder = async () => {
    choosing = true
    folderError = ''
    try {
      const selected = await NativeDialogController.open({
        title: 'Choose an empty folder for application data',
        directory: true,
        multiple: false,
        defaultPath: dataFolder,
      })
      if (typeof selected === 'string') {
        await pendingWrite
        dataFolder = await invoke<string>('bundle_change_data_folder', { folder: selected })
        await refreshProfile()
      }
    } catch (error) {
      folderError = String(error)
    } finally {
      choosing = false
    }
  }
</script>

<svelte:window onfocus={refreshOnFocus} />

{#if installedPackage != null}
  {#if !directLaunch}
    <div class="setup" hidden={$runtimeSession != null} inert={$runtimeSession != null}>
      <LaunchSetup {installedPackage} {setResourcePath} {initialLauncherId} {saveShortcut} {beforeLaunch}>
        {#snippet dataLocation()}
          <div class="data-location">
            <span>Data folder</span>
            <code>{dataFolder}</code>
            <button type="button" disabled={choosing} onclick={() => { void changeDataFolder() }}>Change folder</button>
          </div>
          {#if writeError || folderError}
            <p class="data-error" role="alert">{writeError || folderError}</p>
          {/if}
          {#if shortcutError}
            <p class="data-error" role="alert">{shortcutError}</p>
          {/if}
        {/snippet}
      </LaunchSetup>
    </div>
  {/if}
  <ApplicationRuntimeScreen hideHeader={directLaunch} />
  <ToastLayer />
{:else}
  <section class="startup" aria-live="polite">
    {#if startupError}
      <h1>Application could not be opened</h1>
      <p>{startupError}</p>
    {:else}
      <p>Opening application…</p>
    {/if}
  </section>
{/if}

<style>
  .setup { width: 100%; height: 100%; }
  .setup[hidden] { display: none; }
  .data-location {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 24px;
    border-bottom: 1px solid var(--mbc-color-border);
    background: var(--mbc-color-surface);
  }
  .data-location code { flex: 1; overflow-wrap: anywhere; }
  .data-location button { flex: none; padding: 5px 9px; }
  .data-error { margin: 0; padding: 8px 24px; color: #912c29; }
  .startup { padding: 24px; }
</style>
