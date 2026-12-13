import {existsSync} from 'fs'
import {h, Component} from 'preact'

import i18n from '../../i18n.js'
import {showMessageBox, showOpenDialog} from '../../modules/dialog.js'
import * as katago from '../../modules/katago/index.js'
import * as store from '../../modules/katago/store.js'
import {fetchJson} from '../../modules/katago/download.js'
import {isHumanNetwork} from '../../modules/katago/engines.js'
import {
  fallbackHumanNetwork,
  fixedNetworks,
  getFallbackPrograms,
  getHumanNetwork,
  getPrograms,
  parseStrongestNetwork,
  releasesUrl,
  strongestNetworkUrl,
} from '../../modules/katago/releases.js'
import {formatDate, getNetworkLabel, networkNames} from './katagoLabels.js'

const setting = {
  get: (key) => window.sabaki.setting.get(key),
  set: (key, value) => window.sabaki.setting.set(key, value),
}

const t = i18n.context('KataGoTab')

const programNames = {
  eigenavx2: () => t('CPU, modern (AVX2)'),
  opencl: () => t('GPU (OpenCL)'),
  eigen: () => t('CPU, older machines'),
  cuda: () => t('NVIDIA GPU (CUDA, needs NVIDIA libraries)'),
  tensorrt: () => t('NVIDIA GPU (TensorRT, needs NVIDIA libraries)'),
}

function formatSize(bytes) {
  return bytes == null ? '' : `${Math.round(bytes / 1e6)} MB`
}

// Publication dates are only known online, so they are remembered
function rememberDate({file, date}) {
  setting.set('katago.network_dates', {
    ...setting.get('katago.network_dates'),
    [file]: date,
  })
}

function compareVersions(a, b) {
  return b.version.localeCompare(a.version, undefined, {numeric: true})
}

export default class KataGoTab extends Component {
  constructor() {
    super()

    let platform = process.platform

    this.state = {
      programs: getFallbackPrograms(platform),
      strongest: null,
      human: fallbackHumanNetwork,
      downloads: {},
      errors: {},
    }

    this.handleSettingSelect = (evt) => {
      let {name, value} = evt.currentTarget
      this.select(name, value)
    }

    this.handleBrowseClick = async () => {
      let result = await showOpenDialog({
        properties: ['openFile'],
        filters: [{name: t('All Files'), extensions: ['*']}],
      })
      if (!result || result.length === 0) return

      setting.set('katago.custom_path', result[0])
      this.select('katago.program', 'custom')
    }

    this.handleQuickSetupClick = async () => {
      let program = this.state.programs[0]

      await Promise.all([
        this.downloadProgram(program),
        this.downloadNetwork(fixedNetworks[0]),
        this.downloadNetwork(this.state.human),
      ])
    }
  }

  componentDidUpdate(prevProps) {
    if (this.props.active && !prevProps.active) this.refresh()
  }

  componentWillUnmount() {
    for (let {controller} of Object.values(this.state.downloads)) {
      controller.abort()
    }
  }

  async refresh() {
    let [releases, strongest] = await Promise.allSettled([
      fetchJson(releasesUrl),
      fetchJson(strongestNetworkUrl),
    ])

    // Offline, or the answer changed shape: keep what we already know
    try {
      this.setState({
        programs: getPrograms(releases.value, process.platform),
        human: getHumanNetwork(releases.value),
      })
    } catch (err) {}

    try {
      let network = parseStrongestNetwork(strongest.value)

      rememberDate(network)
      setting.set('katago.strongest_network', network.file)
      this.setState({strongest: network})
    } catch (err) {}
  }

  select(key, value) {
    setting.set(key, value)
    this.forceUpdate()
  }

  async runDownload(id, task) {
    if (this.state.downloads[id] != null) return false

    let controller = new AbortController()
    let lastUpdate = 0
    let update = (progress) =>
      this.setState(({downloads}) => ({
        downloads: {...downloads, [id]: {controller, progress}},
      }))
    let finish = (error) =>
      this.setState(({downloads, errors}) => {
        let {[id]: _, ...rest} = downloads
        return {downloads: rest, errors: {...errors, [id]: error}}
      })

    update(null)

    try {
      await task({
        signal: controller.signal,
        onProgress: (received, total) => {
          let now = Date.now()
          if (total == null || now - lastUpdate < 200) return

          lastUpdate = now
          update(received / total)
        },
      })

      finish(null)
      return true
    } catch (err) {
      finish(controller.signal.aborted ? null : err.message)
      return false
    }
  }

  async downloadProgram(program) {
    let id = `${program.version}-${program.backend}`
    let success = await this.runDownload(program.backend, (options) =>
      store.installProgram(katago.getRoot(), program, options),
    )

    if (success && katago.getSelectedProgram() == null) {
      this.select('katago.program', id)
    }
  }

  async downloadNetwork(network) {
    let success = await this.runDownload(network.id, (options) =>
      store.installNetwork(katago.getRoot(), network, options),
    )

    if (
      success &&
      !isHumanNetwork(network.file) &&
      setting.get('katago.analysis_network') == null
    ) {
      this.select('katago.analysis_network', network.file)
    }
  }

  async confirmRemoval(path) {
    let users = setting
      .get('engines.list')
      .map(katago.updateEngine)
      .filter(
        (engine) => engine.path === path || engine.args.includes(`"${path}"`),
      )

    if (users.length === 0) return true

    let answer = await showMessageBox(
      t(
        (p) =>
          `These engines use this file and will stop working: ${p.names}. Delete it anyway?`,
        {names: users.map((x) => x.name).join(', ')},
      ),
      'warning',
      [t('Delete'), t('Cancel')],
      1,
    )

    return answer === 0
  }

  async removeProgram(program) {
    let root = katago.getRoot()
    if (!(await this.confirmRemoval(store.getProgramPath(root, program))))
      return

    store.removeProgram(root, program)
    this.forceUpdate()
  }

  async removeNetwork(file) {
    let root = katago.getRoot()
    if (!(await this.confirmRemoval(store.getNetworkPath(root, file)))) return

    store.removeNetwork(root, file)

    if (setting.get('katago.analysis_network') === file) {
      this.select('katago.analysis_network', null)
    } else {
      this.forceUpdate()
    }
  }

  renderButton(text, onClick) {
    return h('button', {type: 'button', onClick}, text)
  }

  // One entry of the program and network grids. Buttons sit in two fixed
  // slots after the text: Download, Delete or Cancel in the first, and the
  // second one for whatever goes along with it.
  renderCell({title, info, downloadId, primary, secondary, older = false}) {
    let download = this.state.downloads[downloadId]
    let error = this.state.errors[downloadId]

    if (download != null) {
      secondary = h('progress', {value: download.progress, max: 1})
      primary = this.renderButton(t('Cancel'), () =>
        download.controller.abort(),
      )
    }

    return h(
      'li',
      {class: older ? 'older' : null},
      h(
        'div',
        {class: 'text'},
        title,
        h(
          'div',
          {class: error ? 'error' : 'info', title: error || info},
          error || info,
        ),
      ),
      h('div', {class: 'slot'}, primary),
      h('div', {class: 'slot'}, secondary),
    )
  }

  renderRadio(value, checked, disabled, text) {
    return h(
      'label',
      {},
      h('input', {
        type: 'radio',
        name: 'katago.program',
        value,
        checked,
        disabled,
        onChange: this.handleSettingSelect,
      }),
      ' ',
      text,
    )
  }

  renderPrograms() {
    let selected = setting.get('katago.program')
    let installed = store.getInstalledPrograms(katago.getRoot())
    let customPath = setting.get('katago.custom_path')

    let cells = this.state.programs.map((program, i) => {
      let versions = installed
        .filter((x) => x.backend === program.backend)
        .sort(compareVersions)
      let current =
        versions.find((x) => `${x.version}-${x.backend}` === selected) ||
        versions[0]
      let upToDate = versions.some((x) => x.version === program.version)
      let id = current && `${current.version}-${current.backend}`

      let download =
        !upToDate &&
        this.renderButton(t('Download'), () => this.downloadProgram(program))
      let remove =
        current != null &&
        this.renderButton(t('Delete'), () => this.removeProgram(current))

      return this.renderCell({
        title: this.renderRadio(
          id,
          current != null && selected === id,
          current == null,
          programNames[program.backend](),
        ),
        info: [
          (current || program).version,
          formatSize(program.size),
          i === 0 && t('Recommended'),
          current != null && !upToDate && t('Newer available'),
        ]
          .filter((x) => !!x)
          .join(' · '),
        downloadId: program.backend,
        primary: download || remove,
        secondary: download && remove,
      })
    })

    cells.push(
      this.renderCell({
        title: this.renderRadio(
          'custom',
          selected === 'custom',
          customPath == null || !existsSync(customPath),
          t('Use my own KataGo'),
        ),
        info: customPath,
        primary: this.renderButton(t('Browse…'), this.handleBrowseClick),
      }),
    )

    return h('ul', {class: 'katago-grid programs'}, cells)
  }

  renderNetwork(network, installed) {
    let present = installed.includes(network.file)

    // Older downloads of a network that has since been replaced
    let older =
      network.id === 'strongest'
        ? installed.filter((x) => x.startsWith('kata1-') && x !== network.file)
        : network.id === 'human'
          ? installed.filter((x) => isHumanNetwork(x) && x !== network.file)
          : []

    return [
      this.renderCell({
        title: h('label', {}, networkNames[network.id]()),
        info: [
          formatSize(network.size),
          network.date && formatDate(network.date),
          present && t('Installed'),
          !present && older.length > 0 && t('Newer available'),
        ]
          .filter((x) => !!x)
          .join(' · '),
        downloadId: network.id,
        primary: present
          ? this.renderButton(t('Delete'), () =>
              this.removeNetwork(network.file),
            )
          : this.renderButton(t('Download'), () =>
              this.downloadNetwork(network),
            ),
      }),
      older.map((file) =>
        this.renderCell({
          title: h('label', {title: file}, getNetworkLabel(file)),
          primary: this.renderButton(t('Delete'), () =>
            this.removeNetwork(file),
          ),
          older: true,
        }),
      ),
    ]
  }

  renderSelect(name, value, options, onChange) {
    return h(
      'select',
      {name, value, onChange},
      options.map(([key, text]) =>
        h('option', {value: key, selected: key === value}, text),
      ),
    )
  }

  render() {
    let root = katago.getRoot()
    let networks = store.getInstalledNetworks(root)
    let program = katago.getSelectedProgram()
    let mainNetworks = networks.filter((x) => !isHumanNetwork(x))
    let {programs, strongest, human} = this.state

    return h(
      'div',
      {class: 'katago'},
      h(
        'div',
        {class: 'katago-content'},
        programs.length > 0 &&
          program == null &&
          mainNetworks.length === 0 &&
          h(
            'p',
            {},
            this.renderButton(t('Quick setup'), this.handleQuickSetupClick),
            ' ',
            t('Downloads the recommended program and networks.'),
          ),
        h('h3', {}, t('Program')),
        this.renderPrograms(),
        h('h3', {}, t('Networks')),
        h(
          'ul',
          {class: 'katago-grid'},
          [...fixedNetworks, strongest, human]
            .filter((x) => x != null)
            .map((x) => this.renderNetwork(x, networks)),
        ),
        h(
          'div',
          {class: 'analysis'},
          h('h3', {}, t('Analysis engine (used for all games)')),
          this.renderSelect(
            'katago.analysis_network',
            setting.get('katago.analysis_network'),
            mainNetworks.map((x) => [x, getNetworkLabel(x)]),
            this.handleSettingSelect,
          ),
        ),
      ),
    )
  }
}
