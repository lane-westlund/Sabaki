// Ties the KataGo building blocks to the app's settings and user data folder.

import {existsSync} from 'fs'
import {spawn} from 'child_process'
import {cpus} from 'os'
import {dirname, join} from 'path'
import argvsplit from 'argv-split'

import {
  buildAnalysisEngine,
  buildOpponentEngine,
  isHumanNetwork,
  isWeakChoice,
} from './engines.js'
import * as store from './store.js'

const setting = {
  get: (key) => window.sabaki.setting.get(key),
}

export function getRoot() {
  return join(window.sabaki.setting.userDataDirectory, 'katago')
}

// `katago.program` is either `custom` or `<version>-<backend>`.
export function getSelectedProgram() {
  let id = setting.get('katago.program')
  if (id == null) return null

  if (id === 'custom') {
    let path = setting.get('katago.custom_path')
    return path != null && existsSync(path) ? {backend: 'custom', path} : null
  }

  let program = store
    .getInstalledPrograms(getRoot())
    .find((x) => `${x.version}-${x.backend}` === id)

  return program == null
    ? null
    : {...program, path: store.getProgramPath(getRoot(), program)}
}

export function getOverrides(program) {
  let root = getRoot()

  return {
    homeDataDir: root,
    logDir: join(root, 'logs'),
    // The analyzer and the opponent run side by side on the same processor
    numSearchThreads: program.backend.startsWith('eigen')
      ? Math.max(1, Math.floor(cpus().length / 2))
      : null,
  }
}

// The engine that does all analysis, or null if KataGo isn't set up.
export function getAnalysisEngine() {
  let program = getSelectedProgram()
  let file =
    setting.get('katago.analysis_network') ??
    store.getInstalledNetworks(getRoot()).find((x) => !isHumanNetwork(x))
  if (program == null || file == null) return null

  let network = store.getNetworkPath(getRoot(), file)
  let config = store.findConfig(program.path, 'default_gtp.cfg')
  if (!existsSync(network) || config == null) return null

  return buildAnalysisEngine({
    program: program.path,
    network,
    config,
    overrides: getOverrides(program),
  })
}

// The entry for an opponent with these choices, or null while a program or
// network it needs is missing. It always uses the selected program.
export function getOpponentEngine(name, choices) {
  let program = getSelectedProgram()
  if (program == null) return null

  let networks = store.getInstalledNetworks(getRoot())
  let main = networks.filter((x) => !isHumanNetwork(x))
  let network = [
    choices.type === 'full' ? choices.network : null,
    setting.get('katago.analysis_network'),
    main[0],
  ].find((x) => main.includes(x))
  // Newest first
  let humanNetwork = networks.filter(isHumanNetwork).sort().reverse()[0]
  let human = choices.type === 'human'
  if (network == null || (human && humanNetwork == null)) return null

  let config = store.findConfig(
    program.path,
    human ? 'gtp_human5k_example.cfg' : 'default_gtp.cfg',
  )
  if (config == null) return null

  let overrides = getOverrides(program)
  // The human config brings its own thread count
  if (human) delete overrides.numSearchThreads

  return buildOpponentEngine({
    ...choices,
    name,
    program: program.path,
    network: store.getNetworkPath(getRoot(), network),
    humanNetwork: human ? store.getNetworkPath(getRoot(), humanNetwork) : null,
    config,
    overrides,
  })
}

// Brings a KataGo opponent entry up to date with its choices and the current
// installation. Other entries, and those that can't be built, keep their path
// and arguments.
export function updateEngine(engine) {
  let choices = engine.katago
  if (choices?.role !== 'opponent' || choices.type == null) return engine

  let built = getOpponentEngine(engine.name, choices)

  return {
    ...engine,
    ...built,
    commands: '',
    katago: {...choices, weak: isWeakChoice(choices)},
  }
}

// Starts an engine entry once and asks for its name. The first run on a GPU
// includes KataGo's tuning, so there is deliberately no timeout.
export function testEngine({path, args}, {signal} = {}) {
  return new Promise((resolve, reject) => {
    let child = spawn(path, argvsplit(args), {cwd: dirname(path), signal})
    let stdout = ''
    let stderr = ''

    child.stdout.on('data', (data) => (stdout += data))
    child.stderr.on('data', (data) => (stderr = (stderr + data).slice(-2000)))
    child.stdin.on('error', () => {})
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0 && stdout.startsWith('=')) resolve()
      else reject(new Error(stderr.trim() || `Exit code ${code}`))
    })

    child.stdin.end('name\nquit\n')
  })
}
