// Where downloaded KataGo files live, below `<userData>/katago`:
//
//   programs/<version>-<backend>/katago[.exe]
//   networks/<file>.bin.gz

import {existsSync, readdirSync, realpathSync, rmSync} from 'fs'
import {dirname, join} from 'path'

import {downloadFile, unzip} from './download.js'

const executable = process.platform === 'win32' ? 'katago.exe' : 'katago'

export function getProgramDirectory(root, {version, backend}) {
  return join(root, 'programs', `${version}-${backend}`)
}

export function getProgramPath(root, program) {
  return join(getProgramDirectory(root, program), executable)
}

export function getInstalledPrograms(root) {
  let directory = join(root, 'programs')
  if (!existsSync(directory)) return []

  return readdirSync(directory)
    .map((name) => name.match(/^(v[\d.]+)-(\w+)$/))
    .filter((match) => match != null)
    .map(([, version, backend]) => ({version, backend}))
    .filter((program) => existsSync(getProgramPath(root, program)))
}

export function getNetworkPath(root, file) {
  return join(root, 'networks', file)
}

export function getInstalledNetworks(root) {
  let directory = join(root, 'networks')
  if (!existsSync(directory)) return []

  return readdirSync(directory).filter((x) => x.endsWith('.bin.gz'))
}

export async function installProgram(root, program, options) {
  let directory = getProgramDirectory(root, program)
  let zipPath = `${directory}.zip`

  await downloadFile(program.url, zipPath, {
    ...options,
    sha256: program.sha256,
  })

  try {
    unzip(zipPath, directory)
  } catch (err) {
    rmSync(directory, {recursive: true, force: true})
    throw err
  } finally {
    rmSync(zipPath, {force: true})
  }
}

export async function installNetwork(root, network, options) {
  await downloadFile(network.url, getNetworkPath(root, network.file), {
    ...options,
    sha256: network.sha256,
  })
}

export function removeProgram(root, program) {
  rmSync(getProgramDirectory(root, program), {recursive: true, force: true})
}

export function removeNetwork(root, file) {
  rmSync(getNetworkPath(root, file), {force: true})
}

// Downloaded releases ship their configs next to the program. A user's own
// KataGo (e.g. from Homebrew) usually keeps them under `share/katago`.
export function findConfig(programPath, name) {
  let real = programPath

  try {
    real = realpathSync(programPath)
  } catch (err) {}

  let directory = dirname(real)

  return (
    [
      join(directory, name),
      join(directory, 'configs', name),
      join(directory, '..', 'share', 'katago', 'configs', name),
    ].find((path) => existsSync(path)) || null
  )
}
