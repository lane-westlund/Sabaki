import {h, Component} from 'preact'

import i18n from '../../i18n.js'
import sabaki from '../../modules/sabaki.js'
import * as katago from '../../modules/katago/index.js'
import * as store from '../../modules/katago/store.js'
import {isHumanNetwork, isWeakEngine} from '../../modules/katago/engines.js'
import {getNetworkLabel} from './katagoLabels.js'

const t = i18n.context('AnalyzerSelect')

const setting = {
  get: (key) => window.sabaki.setting.get(key),
  set: (key, value) => window.sabaki.setting.set(key, value),
}

// Picks the engine that analyzes: KataGo with one of its networks, or any
// full strength engine of the list.
export default class AnalyzerSelect extends Component {
  constructor() {
    super()

    this.handleChange = (evt) => {
      let [kind, ...rest] = evt.currentTarget.value.split(':')
      let value = rest.join(':')

      if (kind === 'katago') {
        setting.set('katago.analysis_network', value)
        setting.set('engines.analyzer', null)
      } else {
        setting.set('engines.analyzer', kind === 'engine' ? value : null)
      }

      this.forceUpdate()
      sabaki.changeAnalyzer()
    }

    this.handleLimitChange = (evt) => {
      let {name, value, type} = evt.currentTarget

      if (type === 'number') {
        value = Math.max(1, Math.round(+value) || setting.get(name))
        evt.currentTarget.value = value
      }

      setting.set(name, value)
      this.forceUpdate()

      if (sabaki.state.fullGameAnalysis != null) {
        // Which can't go on without a limit
        if (value === 'none') sabaki.stopAnalysis()
      } else if (sabaki.state.analyzingEngineSyncerId != null) {
        // Analyze the current position again under the new limit
        sabaki.analyzeMove(sabaki.state.treePosition)
      }
    }
  }

  renderLimit() {
    let type = setting.get('engines.analysis_limit')
    let key =
      type === 'time'
        ? 'engines.analysis_max_time'
        : 'engines.analysis_max_visits'

    return [
      h('label', {for: 'analysis-limit'}, t('Limit analysis by')),
      h(
        'select',
        {
          id: 'analysis-limit',
          class: 'limit',
          name: 'engines.analysis_limit',
          value: type,
          onChange: this.handleLimitChange,
        },
        [
          ['none', t('No limit')],
          ['time', t('Time')],
          ['visits', t('Visits')],
        ].map(([value, text]) =>
          h('option', {value, selected: value === type}, text),
        ),
      ),
      type !== 'none' &&
        h('input', {
          type: 'number',
          name: key,
          min: 1,
          value: setting.get(key),
          onChange: this.handleLimitChange,
        }),
      type === 'time' && h('span', {}, t('seconds')),
    ]
  }

  render({engines}) {
    let networks =
      katago.getSelectedProgram() == null
        ? []
        : store
            .getInstalledNetworks(katago.getRoot())
            .filter((x) => !isHumanNetwork(x))
    let others = engines.filter((x) => x.name && !isWeakEngine(x))
    let name = setting.get('engines.analyzer')
    let network = setting.get('katago.analysis_network') ?? networks[0]

    let value = others.some((x) => x.name === name)
      ? `engine:${name}`
      : networks.includes(network)
        ? `katago:${network}`
        : 'attached'
    let options = [
      ...networks.map((x) => [`katago:${x}`, `KataGo: ${getNetworkLabel(x)}`]),
      networks.length === 0 && ['attached', t('Any attached engine')],
      ...others.map((x) => [`engine:${x.name}`, x.name]),
    ].filter((x) => !!x)

    return h(
      'p',
      {class: 'analyzer'},
      h('label', {for: 'analyzer-select'}, t('Analysis engine')),
      h(
        'select',
        {id: 'analyzer-select', value, onChange: this.handleChange},
        options.map(([key, text]) =>
          h('option', {value: key, selected: key === value}, text),
        ),
      ),
      this.renderLimit(),
    )
  }
}
