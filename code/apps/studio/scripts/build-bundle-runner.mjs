import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

if (process.platform !== 'win32') {
  if (process.argv.includes('--if-windows')) process.exit(0)
  throw new Error('The Bundle runner is built on Windows with the x64 MSVC Rust target.')
}

const studio = fileURLToPath(new URL('..', import.meta.url))
const target = 'x86_64-pc-windows-msvc'
const targetDir = join(studio, 'src-tauri', 'target')
const runnerDir = join(targetDir, 'bundle-runner')
const env = { ...process.env }
delete env.TAURI_CONFIG
env.TAURI_ENV_TARGET_TRIPLE = target

function run(program, args) {
  const result = spawnSync(program, args, { cwd: studio, env, stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}

mkdirSync(runnerDir, { recursive: true })
const iconPath = join(runnerDir, 'icon.ico')
if (!existsSync(iconPath)) {
  // tauri-build requires an icon. This transparent 1x1 placeholder is removed
  // from the exported EXE's icon group so Windows can use its default icon.
  const icon = Buffer.alloc(70)
  icon.writeUInt16LE(1, 2)
  icon.writeUInt16LE(1, 4)
  icon[6] = 1
  icon[7] = 1
  icon.writeUInt16LE(1, 10)
  icon.writeUInt16LE(32, 12)
  icon.writeUInt32LE(48, 14)
  icon.writeUInt32LE(22, 18)
  icon.writeUInt32LE(40, 22)
  icon.writeUInt32LE(1, 26)
  icon.writeUInt32LE(2, 30)
  icon.writeUInt16LE(1, 34)
  icon.writeUInt16LE(32, 36)
  icon.writeUInt32LE(4, 42)
  icon[66] = 0x80
  writeFileSync(iconPath, icon)
}

const vite = fileURLToPath(new URL('./bin/vite.js', import.meta.resolve('vite/package.json')))
run(process.execPath, [vite, 'build', '--mode', 'bundle-runner'])
run('cargo', [
  'build', '--locked', '--release', '--target', target, '--target-dir', targetDir,
  '--manifest-path', 'src-tauri/Cargo.toml', '--features', 'bundle-runner', '--bin', 'mebaco-studio',
])
const temporary = join(runnerDir, `template-${process.pid}.exe`)
copyFileSync(join(targetDir, target, 'release', 'mebaco-studio.exe'), temporary)
renameSync(temporary, join(runnerDir, 'template.exe'))
