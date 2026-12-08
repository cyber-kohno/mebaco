<script lang="ts">
  import LaunchSetup from './LaunchSetup.svelte'
  import ClientLaunchShortcutController from '../client-launch-shortcut-controller'
  import ClientNavigation from '../client-navigation-store'
  import ClientPackageStore from '../client-package-store'

  let { installationId }: { installationId: string } = $props()
  const packageStore = ClientPackageStore.value
  const installedPackage = $derived(
    $packageStore.packages.find((item) => item.installationId === installationId) ?? null,
  )
</script>

<LaunchSetup
  {installedPackage}
  setResourcePath={(resourceId, path) => ClientPackageStore.setResourcePath(installationId, resourceId, path)}
  onBack={ClientNavigation.openPackages}
  saveShortcut={async (launcherId) => {
    if (installedPackage == null) return 'cancelled'
    return ClientLaunchShortcutController.create(installedPackage, launcherId)
  }}
/>
