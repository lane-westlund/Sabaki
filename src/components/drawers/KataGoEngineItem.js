import {h, Component} from 'preact'

import i18n from '../../i18n.js'
import * as katago from '../../modules/katago/index.js'
import * as store from '../../modules/katago/store.js'
import {
  getDefaultName,
  isHumanNetwork,
  ranks,
} from '../../modules/katago/engines.js'
import {getNetworkLabel} from './katagoLabels.js'

const t = i18n.context('KataGoEngineItem')

// An engine list entry for a KataGo opponent: its path and arguments are built
// from the choices made here.
export default class KataGoEngineItem extends Component {
  constructor() {
    super()

    this.state = {test: null}

    this.update = (changes, name = this.props.name) => {
      let {id, katago: current, path, args, onChange} = this.props
      let choices = {...current, ...changes}
      if (choices.autoName) name = getDefaultName(choices)

      onChange(
        id,
        katago.updateEngine({
          name,
          path,
          args,
          commands: '',
          katago: choices,
        }),
      )
    }

    this.handleSelect = (evt) => {
      let {name, value} = evt.currentTarget
      this.update({[name]: value})
    }

    this.handleYearChange = (evt) => {
      let year = Math.round(+evt.currentTarget.value) || 1950
      this.update({proYear: Math.min(2023, Math.max(1800, year))})
    }

    this.handleNameChange = (evt) => {
      let name = evt.currentTarget.value.trim()
      this.update({autoName: name === ''}, name)
    }

    this.handleTestClick = async () => {
      let {name, path, args, katago: choices} = this.props
      let engine = katago.updateEngine({name, path, args, katago: choices})
      let report = (result) => this.setState({test: {args, ...result}})

      this.controller = new AbortController()
      report({running: true})

      try {
        await katago.testEngine(engine, {signal: this.controller.signal})
        report({ok: true})
      } catch (err) {
        report({error: err.message})
      }
    }
  }

  componentWillUnmount() {
    if (this.controller != null) this.controller.abort()
  }

  renderSelect(name, options) {
    let value = this.props.katago[name]

    return h(
      'select',
      {name, value, onChange: this.handleSelect},
      options.map(([key, text]) =>
        h('option', {value: key, selected: key === value}, text),
      ),
    )
  }

  render({id, name, path, args, katago: choices, onRemove}) {
    let {type, style, proYear} = choices
    let buildable = katago.getOpponentEngine(name, choices) != null
    // A result only counts for the arguments it was obtained with
    let test =
      this.state.test != null && this.state.test.args === args
        ? this.state.test
        : null
    let networks = store
      .getInstalledNetworks(katago.getRoot())
      .filter((x) => !isHumanNetwork(x))

    return h(
      'li',
      {class: 'katago-engine'},
      h(
        'h3',
        {},
        h(
          'a',
          {
            class: 'remove',
            title: t('Remove'),
            onClick: () => onRemove({id}),
          },

          h('img', {src: './node_modules/@primer/octicons/build/svg/x-16.svg'}),
        ),
        h('input', {
          type: 'text',
          placeholder: getDefaultName(choices),
          value: name,
          onChange: this.handleNameChange,
        }),
      ),
      h(
        'p',
        {},
        h('label', {}, t('Type')),
        this.renderSelect('type', [
          ['human', t('Human-like')],
          ['full', t('Full strength')],
        ]),
      ),
      type === 'human'
        ? h(
            'p',
            {},
            h('label', {}, t('Imitates')),
            this.renderSelect('style', [
              ['modern', t('Rank, modern openings')],
              ['preaz', t('Rank, pre-AI openings')],
              ['pro', t('Professional of a year')],
            ]),
            style === 'pro'
              ? h('input', {
                  type: 'number',
                  min: 1800,
                  max: 2023,
                  value: proYear,
                  onChange: this.handleYearChange,
                })
              : this.renderSelect(
                  'rank',
                  ranks.map((x) => [x, x]),
                ),
          )
        : [
            h(
              'p',
              {},
              h('label', {}, t('Network')),
              this.renderSelect('network', [
                ['', t('Same as analysis engine')],
                ...networks.map((x) => [x, getNetworkLabel(x)]),
              ]),
            ),
            h(
              'p',
              {},
              h('label', {}, t('Strength')),
              this.renderSelect('strength', [
                ['fast', t('Fast')],
                ['normal', t('Normal')],
                ['strong', t('Strong')],
              ]),
            ),
          ],
      h(
        'p',
        {},
        h(
          'button',
          {
            type: 'button',
            disabled: !buildable || (test != null && test.running),
            onClick: this.handleTestClick,
          },
          t('Test'),
        ),
        h(
          'span',
          {class: !buildable || (test && test.error) ? 'error' : 'info'},
          !buildable &&
            t('Something this engine needs is missing. See the KataGo tab.'),
          test && test.running && t('Testing…'),
          test && test.ok && t('The engine works.'),
          test && test.error,
        ),
      ),
    )
  }
}
