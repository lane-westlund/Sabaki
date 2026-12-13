import assert from 'assert'
import argvsplit from 'argv-split'

import {
  buildOpponentEngine,
  getDefaultName,
  getHumanProfile,
  isWeakEngine,
  ranks,
} from '../src/modules/katago/engines.js'
import {
  getHumanNetwork,
  getPrograms,
  fallbackHumanNetwork,
} from '../src/modules/katago/releases.js'

function release(tag, date, names) {
  return {
    tag_name: tag,
    published_at: date,
    assets: names.map((name) => ({
      name,
      size: 1,
      digest: 'sha256:abc',
      browser_download_url: `https://example.org/${name}`,
    })),
  }
}

describe('katago', () => {
  describe('releases', () => {
    let releases = [
      release('v2.0.0', '2027-01-01', [
        'katago-v2.0.0-cuda12.8-cudnn9.8.0-linux-x64.zip',
        'katago-v2.0.0-eigen-linux-x64+bs50.zip',
      ]),
      release('v1.19.0', '2026-10-01', [
        'katago-v1.19.0-eigen-linux-x64.zip',
        'katago-v1.19.0-eigenavx2-windows-x64.zip',
      ]),
    ]

    it('takes each backend from the newest release that has it', () => {
      let programs = getPrograms(releases, 'linux')
      let version = (backend) =>
        programs.find((x) => x.backend === backend).version

      assert.strictEqual(version('cuda'), 'v2.0.0')
      assert.strictEqual(version('eigen'), 'v1.19.0')
      assert.strictEqual(version('eigenavx2'), 'v1.18.1')
    })

    it('has no programs for macOS', () => {
      assert.deepStrictEqual(getPrograms(releases, 'darwin'), [])
    })

    it('falls back to the known human network', () => {
      assert.strictEqual(getHumanNetwork(releases), fallbackHumanNetwork)
    })
  })

  describe('engines', () => {
    let options = {
      name: 'Human',
      program: '/k/katago',
      network: '/a b/main.bin.gz',
      humanNetwork: '/a b/human.bin.gz',
      config: '/k/gtp.cfg',
      style: 'modern',
      rank: '5k',
    }

    it('lists ranks from 20k to 9d', () => {
      assert.strictEqual(ranks.length, 29)
      assert.strictEqual(ranks[0], '20k')
      assert.strictEqual(ranks[28], '9d')
    })

    it('names human profiles', () => {
      assert.strictEqual(getHumanProfile(options), 'rank_5k')
      assert.strictEqual(
        getHumanProfile({style: 'preaz', rank: '1d'}),
        'preaz_1d',
      )
      assert.strictEqual(
        getHumanProfile({style: 'pro', proYear: 1950}),
        'proyear_1950',
      )
    })

    it('names entries after their choices', () => {
      assert.strictEqual(
        getDefaultName({...options, type: 'human'}),
        'KataGo Human 5k',
      )
      assert.strictEqual(
        getDefaultName({type: 'full', strength: 'fast'}),
        'KataGo fast',
      )
    })

    it('builds a weak human-like entry with quoted paths', () => {
      let engine = buildOpponentEngine({...options, type: 'human'})

      assert.deepStrictEqual(argvsplit(engine.args), [
        'gtp',
        '-model',
        '/a b/main.bin.gz',
        '-human-model',
        '/a b/human.bin.gz',
        '-config',
        '/k/gtp.cfg',
        '-override-config',
        'humanSLProfile=rank_5k',
      ])
      assert.ok(isWeakEngine(engine))
    })

    it('treats only strong full-strength entries as analyzers', () => {
      let build = (strength) =>
        buildOpponentEngine({...options, type: 'full', strength})

      assert.ok(isWeakEngine(build('normal')))
      assert.ok(!isWeakEngine(build('strong')))
      assert.ok(!build('strong').args.includes('human'))
    })
  })
})
