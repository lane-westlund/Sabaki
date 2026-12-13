import i18n from '../../i18n.js'
import {fixedNetworks} from '../../modules/katago/releases.js'

const t = i18n.context('KataGoTab')

export const networkNames = {
  small: () => t('Small'),
  medium: () => t('Medium'),
  large: () => t('Large'),
  strongest: () => t('Latest strongest'),
  human: () => t('Human-like'),
}

// `2026-11-01` to `01-11-2026`
export function formatDate(date) {
  return date.split('-').reverse().join('-')
}

// Which network a file is, e.g. `Latest strongest · 01-11-2026 · kata1-…`
export function getNetworkLabel(file) {
  let fixed = fixedNetworks.find((x) => x.file === file)
  let date = window.sabaki.setting.get('katago.network_dates')[file]
  let strongest = window.sabaki.setting.get('katago.strongest_network')
  let name =
    fixed != null
      ? networkNames[fixed.id]()
      : !file.startsWith('kata1-')
        ? null
        : strongest == null
          ? t('Strongest')
          : strongest === file
            ? networkNames.strongest()
            : t('Earlier strongest')

  return [name, date && formatDate(date), file].filter((x) => !!x).join(' · ')
}
