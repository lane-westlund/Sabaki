// What can be downloaded: KataGo programs and networks. Everything here is pure
// so it can be unit-tested without Electron or a network connection.

const download = 'https://github.com/lightvector/KataGo/releases/download'

export const releasesUrl =
  'https://api.github.com/repos/lightvector/KataGo/releases?per_page=30'
export const strongestNetworkUrl =
  'https://katagotraining.org/api/networks/get_strongest/'

// Order is the order of preference in the UI.
export const backends = ['eigenavx2', 'opencl', 'eigen', 'cuda', 'tensorrt']

const backendPatterns = {
  eigenavx2: [/^eigenavx2$/],
  opencl: [/^opencl$/],
  eigen: [/^eigen$/],
  cuda: [/^cuda12\.8-/, /^cuda12\./],
  tensorrt: [/^trt[\d.]+-cuda12\.8$/, /^trt[\d.]+-cuda12\./],
}

const platformNames = {linux: 'linux', win32: 'windows'}

export const fixedNetworks = [
  {
    id: 'small',
    file: 'b10c384h6nbttflrs.bin.gz',
    url: `${download}/v1.17.1/b10c384h6nbttflrs.bin.gz`,
    size: 38200000,
  },
  {
    id: 'medium',
    file: 'b10c512h8nbt3tflrs-fson-silu-rsnh.bin.gz',
    url: `${download}/v1.17.1/b10c512h8nbt3tflrs-fson-silu-rsnh.bin.gz`,
    size: 94300000,
  },
  {
    id: 'large',
    file: 'b11c768h12nbt3tflrs-fson-silu.bin.gz',
    url: `${download}/v1.17.1/b11c768h12nbt3tflrs-fson-silu.bin.gz`,
    size: 211700000,
  },
]

export const fallbackHumanNetwork = {
  id: 'human',
  file: 'b18c384nbt-humanv0.bin.gz',
  url: `${download}/v1.15.0/b18c384nbt-humanv0.bin.gz`,
  size: 99066230,
}

const fallbackVersion = 'v1.18.1'

export function getFallbackPrograms(platform) {
  let os = platformNames[platform]
  if (os == null) return []

  let names = {
    eigenavx2: 'eigenavx2',
    opencl: 'opencl',
    eigen: 'eigen',
    cuda: 'cuda12.8-cudnn9.8.0',
    tensorrt: 'trt10.9.0-cuda12.8',
  }

  return backends.map((backend) => {
    let file = `katago-${fallbackVersion}-${names[backend]}-${os}-x64.zip`

    return {
      backend,
      version: fallbackVersion,
      file,
      url: `${download}/${fallbackVersion}/${file}`,
      size: null,
      sha256: null,
    }
  })
}

function parseDigest(digest) {
  return digest != null && digest.startsWith('sha256:') ? digest.slice(7) : null
}

function publishedReleases(releases) {
  return releases
    .filter((release) => !release.draft && !release.prerelease)
    .sort((a, b) => (a.published_at < b.published_at ? 1 : -1))
}

// For every backend, the newest release that ships it for this platform. Not
// every release has every backend. Backends missing from the release list keep
// their built-in fallback.
export function getPrograms(releases, platform) {
  let os = platformNames[platform]
  let fallback = getFallbackPrograms(platform)

  return fallback.map((program) => {
    for (let release of publishedReleases(releases)) {
      let prefix = `katago-${release.tag_name}-`
      let suffix = `-${os}-x64.zip`
      let candidates = release.assets
        .filter((x) => x.name.startsWith(prefix) && x.name.endsWith(suffix))
        .map((x) => [x.name.slice(prefix.length, -suffix.length), x])

      for (let pattern of backendPatterns[program.backend]) {
        let match = candidates.find(([name]) => pattern.test(name))
        if (match == null) continue

        let [, asset] = match

        return {
          backend: program.backend,
          version: release.tag_name,
          file: asset.name,
          url: asset.browser_download_url,
          size: asset.size,
          sha256: parseDigest(asset.digest),
        }
      }
    }

    return program
  })
}

export function getHumanNetwork(releases) {
  for (let release of publishedReleases(releases)) {
    let asset = release.assets.find(
      (x) => /human/i.test(x.name) && x.name.endsWith('.bin.gz'),
    )
    if (asset == null) continue

    return {
      id: 'human',
      file: asset.name,
      url: asset.browser_download_url,
      size: asset.size,
      sha256: parseDigest(asset.digest),
    }
  }

  return fallbackHumanNetwork
}

export function parseStrongestNetwork(data) {
  let file = data.model_file.split('/').pop()

  return {
    id: 'strongest',
    file,
    url: data.model_file,
    size: data.model_file_bytes,
    sha256: data.model_file_sha256,
    date: data.created_at.slice(0, 10),
  }
}
