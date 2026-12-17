import release from '../../../../release/studio-mcp.json'
import versionSource from '../../../../apps/studio/src/system/version.ts?raw'

const generation = (name) => {
  const match = versionSource.match(new RegExp(`^export const ${name} = (\\d+)\\s*$`, 'm'))
  if (!match) throw new Error(`Missing ${name} in Studio version definitions`)
  return Number(match[1])
}
const version = release.releaseVersion

export const downloadReleases = [{
  version,
  apiGen: generation('API_GEN'),
  schemaGen: generation('SCHEMA_GEN'),
  bridgeProtocolGen: release.bridgeProtocolGen,
  studioUrl: `https://github.com/cyber-kohno/mebaco/releases/download/${version}/mebaco-studio.exe`,
  mcpUrl: `https://github.com/cyber-kohno/mebaco/releases/download/${version}/mebaco-mcp.exe`,
}]
