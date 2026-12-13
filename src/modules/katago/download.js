// File downloads and unpacking. Uses Node's `https` rather than `fetch`, since
// release assets don't allow cross-origin requests from the renderer.

import {createHash} from 'crypto'
import {
  chmodSync,
  createWriteStream,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'fs'
import {get} from 'https'
import {dirname, join, resolve, sep} from 'path'
import {unzipSync} from 'fflate'

const maxRedirects = 5

function request(url, {signal}, redirects = 0) {
  return new Promise((resolve, reject) => {
    let req = get(
      url,
      {headers: {'User-Agent': 'Sabaki'}, signal, timeout: 30000},
      (res) => {
        let {statusCode, headers} = res

        if (statusCode >= 300 && statusCode < 400 && headers.location) {
          res.resume()

          if (redirects >= maxRedirects) {
            reject(new Error('Too many redirects'))
          } else {
            let next = new URL(headers.location, url).href
            resolve(request(next, {signal}, redirects + 1))
          }
        } else if (statusCode !== 200) {
          res.resume()
          reject(new Error(`HTTP ${statusCode}`))
        } else {
          resolve(res)
        }
      },
    )

    req.on('timeout', () => req.destroy(new Error('Connection timed out')))
    req.on('error', reject)
  })
}

export async function fetchJson(url, {signal} = {}) {
  let res = await request(url, {signal})
  let chunks = []

  for await (let chunk of res) chunks.push(chunk)

  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

// Downloads to `<path>.part` first, so an interrupted or corrupt download never
// looks installed.
export async function downloadFile(
  url,
  path,
  {sha256 = null, signal, onProgress = () => {}} = {},
) {
  let partPath = `${path}.part`

  mkdirSync(dirname(path), {recursive: true})

  try {
    let res = await request(url, {signal})
    let total = +res.headers['content-length'] || null
    let received = 0
    let hash = createHash('sha256')
    let file = createWriteStream(partPath)

    await new Promise((resolve, reject) => {
      let fail = (err) => {
        res.destroy()
        file.destroy()
        reject(err)
      }

      res.on('data', (chunk) => {
        received += chunk.length
        hash.update(chunk)
        onProgress(received, total)
      })
      res.on('error', fail)
      res.on('aborted', () => fail(new Error('Download interrupted')))
      file.on('error', fail)
      file.on('finish', resolve)
      res.pipe(file)
    })

    if (total != null && received !== total) {
      throw new Error('Download incomplete')
    }

    if (sha256 != null && hash.digest('hex') !== sha256.toLowerCase()) {
      throw new Error('Checksum mismatch')
    }

    renameSync(partPath, path)
  } catch (err) {
    rmSync(partPath, {force: true})
    throw err
  }
}

export function unzip(zipPath, directory) {
  let files = unzipSync(readFileSync(zipPath))
  let root = resolve(directory)

  for (let [name, data] of Object.entries(files)) {
    if (name.endsWith('/')) continue

    let target = resolve(join(root, name))
    if (!target.startsWith(root + sep)) {
      throw new Error(`Unsafe path in archive: ${name}`)
    }

    mkdirSync(dirname(target), {recursive: true})
    writeFileSync(target, data)

    if (/^katago(\.exe)?$/.test(name)) chmodSync(target, 0o755)
  }
}
