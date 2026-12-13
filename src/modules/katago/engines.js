// Builds Sabaki engine entries ({name, path, args, commands}) for KataGo. The
// extra `katago` field records what an entry is, so analysis is never given to a
// weakened one.

export const ranks = [
  ...[...Array(20)].map((_, i) => `${20 - i}k`),
  ...[...Array(9)].map((_, i) => `${i + 1}d`),
]

export const strengths = {fast: 50, normal: 250, strong: 1000}

export const analysisEngineName = 'KataGo Analysis'

export function getHumanProfile({style, rank, proYear}) {
  if (style === 'pro') return `proyear_${proYear}`
  return `${style === 'preaz' ? 'preaz' : 'rank'}_${rank}`
}

export const defaultChoices = {
  type: 'human',
  style: 'modern',
  rank: '5k',
  proYear: 1950,
  strength: 'strong',
  // Full strength only; empty means the analysis engine's network
  network: '',
  autoName: true,
}

export function getDefaultName({type, style, rank, proYear, strength}) {
  if (type !== 'human') return `KataGo ${strength}`
  if (style === 'pro') return `KataGo Pro ${proYear}`
  return `KataGo Human ${rank}${style === 'preaz' ? ' (pre-AI)' : ''}`
}

export function isHumanNetwork(file) {
  return /human/i.test(file)
}

export function isWeakChoice({type, strength}) {
  return type === 'human' || strength !== 'strong'
}

function quote(value) {
  return `"${value}"`
}

function buildArgs({network, humanNetwork, config, overrides}) {
  let args = ['gtp', '-model', quote(network)]

  if (humanNetwork != null) args.push('-human-model', quote(humanNetwork))
  args.push('-config', quote(config))

  // KataGo separates overrides by commas, so such values can't be passed.
  let pairs = Object.entries(overrides)
    .filter(([, value]) => value != null && !`${value}`.includes(','))
    .map(([key, value]) => `${key}=${value}`)

  if (pairs.length > 0) args.push('-override-config', quote(pairs.join(',')))

  return args.join(' ')
}

export function buildAnalysisEngine({
  program,
  network,
  config,
  overrides = {},
}) {
  return {
    name: analysisEngineName,
    path: program,
    args: buildArgs({network, config, overrides}),
    commands: '',
    katago: {role: 'analysis', weak: false},
  }
}

export function buildOpponentEngine({
  name,
  program,
  network,
  humanNetwork,
  config,
  type,
  style,
  rank,
  proYear,
  strength,
  overrides = {},
}) {
  let human = type === 'human'

  return {
    name,
    path: program,
    args: buildArgs({
      network,
      humanNetwork: human ? humanNetwork : null,
      config,
      overrides: {
        ...overrides,
        ...(human
          ? {humanSLProfile: getHumanProfile({style, rank, proYear})}
          : {maxVisits: strengths[strength]}),
      },
    }),
    commands: '',
    katago: {role: 'opponent', weak: isWeakChoice({type, strength})},
  }
}

export function isWeakEngine(engine) {
  return engine != null && engine.katago != null && !!engine.katago.weak
}

export function isKataGoOpponent(engine) {
  return (
    engine != null && engine.katago != null && engine.katago.role === 'opponent'
  )
}
