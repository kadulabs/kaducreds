import { once } from 'node:events'
import { request } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Institution } from 'kaducreds'
import { afterEach, describe, expect, test } from 'vitest'
import { MOST_BYTES, type Refusal } from '../src/api.ts'
import type { Checker } from '../src/server/checker.ts'
import type { PageFile } from '../src/server/page-files.ts'
import type { Remote } from '../src/server/remote.ts'
import { createViewer } from '../src/server/server.ts'

const files = new Map<string, PageFile>([
  ['/index.html', { type: 'text/html; charset=utf-8', content: '<title>Visor</title>', cache: 'no-cache' }],
  ['/assets/a.js', { type: 'text/javascript; charset=utf-8', content: 'let a', cache: 'public' }],
])
const svg = '<svg xmlns="http://www.w3.org/2000/svg"/>'
const university: Institution = {
  name: { es: 'Universidad de Ejemplo', en: 'Example University' },
  website: 'https://www.example.edu',
  country: 'ES',
  address: { es: 'Ejemplo' },
  identifiers: {},
  color: '#1b6b4a',
  logo: { image: Buffer.from(svg), forDark: false },
} as unknown as Institution

const closing: (() => Promise<unknown>)[] = []
afterEach(async () => {
  for (const close of closing.splice(0)) await close()
})

async function open(
  options: { institution?: Institution; check?: Checker['check']; bring?: Remote['bring'] } = {},
) {
  const received: Uint8Array[] = []
  const check: Checker['check'] =
    options.check ??
    (async (content) => {
      received.push(content)
      return { checked: '{"result":"verified"}' }
    })
  const server = createViewer({
    checker: { check, close: async () => {} },
    remote: { bring: options.bring ?? (async () => ({ refusal: 'address-not-allowed' })) },
    files,
    institution: options.institution,
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  closing.push(async () => {
    server.closeAllConnections()
    server.close()
    await once(server, 'close')
  })
  const { port } = server.address() as AddressInfo
  const base = `http://127.0.0.1:${port}`
  return {
    received,
    port,
    get: (path: string, init?: RequestInit) => fetch(`${base}${path}`, init),
    send: (body: string) => fetch(`${base}/api/checks`, { method: 'POST', body }),
    sendAddress: (body: string) => fetch(`${base}/api/addresses`, { method: 'POST', body }),
  }
}

describe('the page', () => {
  test('is in the root, and its files have their type', async () => {
    const { get } = await open()
    const page = await get('/')
    expect(page.status).toBe(200)
    expect(await page.text()).toBe('<title>Visor</title>')
    expect(page.headers.get('content-type')).toBe('text/html; charset=utf-8')
    expect((await get('/assets/a.js?v=1')).headers.get('content-type')).toBe('text/javascript; charset=utf-8')
  })

  test('only lets run what is of the page', async () => {
    const { get } = await open()
    for (const path of ['/', '/assets/a.js', '/api/viewer', '/no-existe']) {
      const { headers } = await get(path)
      expect(headers.get('content-security-policy'), path).toMatch(/^default-src 'none'; script-src 'self';/)
      expect(headers.get('x-content-type-options'), path).toBe('nosniff')
      expect(headers.get('referrer-policy'), path).toBe('no-referrer')
    }
  })

  test('has nothing of the computer where it is', async () => {
    const { port } = await open()
    for (const path of [
      '/../package.json',
      '/%2e%2e/package.json',
      '/assets/../../package.json',
      '//etc/passwd',
      '/__proto__',
      '/constructor',
    ])
      expect(await statusOf(port, path), path).toBe(404)
  })

  test('answers only to what can be asked', async () => {
    const { get } = await open()
    expect((await get('/', { method: 'POST' })).status).toBe(405)
    expect((await get('/api/checks')).status).toBe(405)
    const head = await get('/', { method: 'HEAD' })
    expect([head.status, head.headers.get('content-length'), await head.text()]).toEqual([200, '20', ''])
    expect(await (await get('/healthz')).text()).toBe('ok')
  })
})

describe('the image of the university', () => {
  test('is the one of its configuration', async () => {
    const { get } = await open({ institution: university })
    expect(await (await get('/api/viewer')).json()).toEqual({
      institution: { name: university.name, website: university.website, logo: { forDark: false } },
    })
    expect(await (await get('/brand/style.css')).text()).toBe(':root:root {\n  --brand: #1b6b4a;\n}\n')
  })

  test('has a logo that cannot run anything', async () => {
    const { get } = await open({ institution: university })
    const logo = await get('/brand/logo')
    expect(await logo.text()).toBe(svg)
    expect(logo.headers.get('content-type')).toBe('image/svg+xml')
    expect(logo.headers.get('content-security-policy')).toMatch(/^default-src 'none';.*sandbox$/)
  })

  test('is not needed', async () => {
    const { get } = await open()
    expect(await (await get('/api/viewer')).json()).toEqual({})
    expect(await (await get('/brand/style.css')).text()).toBe('')
    expect((await get('/brand/logo')).status).toBe(404)
  })
})

describe('checking a credential', () => {
  test('answers what has been checked, and nobody keeps it', async () => {
    const { send, received } = await open()
    const answer = await send('{"a":"ñ"}')
    expect([answer.status, await answer.json()]).toEqual([200, { result: 'verified' }])
    expect(answer.headers.get('cache-control')).toBe('no-store')
    expect(received.map((one) => Buffer.from(one).toString())).toEqual(['{"a":"ñ"}'])
  })

  test.each<[Refusal, number]>([
    ['not-json', 400],
    ['not-a-credential', 400],
    ['too-deep', 400],
    ['busy', 503],
    ['too-long', 504],
    ['failed', 500],
  ])('says why it could not: %s', async (refusal, status) => {
    const { send } = await open({ check: async () => ({ refusal }) })
    const answer = await send('{}')
    expect([answer.status, await answer.json()]).toEqual([status, { refusal }])
  })

  test('does not read what is bigger than any credential', async () => {
    const { port, received } = await open()
    // It says how much it is before sending it.
    expect(await upload(port, { 'content-length': MOST_BYTES + 1 }, 0)).toEqual([413, { refusal: 'too-big' }])
    // It does not say it.
    expect(await upload(port, { 'transfer-encoding': 'chunked' }, MOST_BYTES + 1)).toEqual([
      413,
      { refusal: 'too-big' },
    ])
    expect(received).toEqual([])
  })

  test('goes on when who was sending it goes', async () => {
    const { port, get, received } = await open()
    const sending = request({ port, host: '127.0.0.1', path: '/api/checks', method: 'POST' })
    sending.on('error', () => {})
    sending.write('{"a":')
    await new Promise((resolve) => setTimeout(resolve, 50))
    sending.destroy()
    expect((await get('/healthz')).status).toBe(200)
    expect(received).toEqual([])
  })
})

describe('checking a credential that is in an address', () => {
  test('brings it, and checks it as any other', async () => {
    const asked: string[] = []
    const bring: Remote['bring'] = async (address) => {
      asked.push(address)
      return { content: Buffer.from('{"a":"ñ"}') }
    }
    const { sendAddress, received } = await open({ bring })
    const answer = await sendAddress('https://example.org/ñ.jsonld')
    expect([answer.status, await answer.json()]).toEqual([200, { result: 'verified' }])
    expect(asked).toEqual(['https://example.org/ñ.jsonld'])
    expect(received.map((one) => Buffer.from(one).toString())).toEqual(['{"a":"ñ"}'])
  })

  test.each<[Refusal, number]>([
    ['address-not-allowed', 403],
    ['address-not-found', 404],
    ['address-failed', 502],
    ['too-big', 413],
    ['busy', 503],
  ])('says why it could not: %s', async (refusal, status) => {
    const { sendAddress, received } = await open({ bring: async () => ({ refusal }) })
    const answer = await sendAddress('https://example.org/a.jsonld')
    expect([answer.status, await answer.json()]).toEqual([status, { refusal }])
    expect(received).toEqual([])
  })

  test('does not read an address longer than any', async () => {
    const { sendAddress } = await open({ bring: () => expect.fail('it asks for it') })
    const answer = await sendAddress(`https://example.org/${'a'.repeat(5000)}`)
    expect([answer.status, await answer.json()]).toEqual([403, { refusal: 'address-not-allowed' }])
  })
})

/** `fetch` tidies the path before asking for it. */
function statusOf(port: number, path: string): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    request({ port, host: '127.0.0.1', path }, (response) => {
      response.resume()
      resolve(response.statusCode)
    })
      .on('error', reject)
      .end()
  })
}

/** What it answers to some bytes, without waiting to have sent all of them. */
function upload(port: number, headers: Record<string, string | number>, bytes: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const sending = request({ port, host: '127.0.0.1', path: '/api/checks', method: 'POST', headers })
    let answered = false
    sending.on('response', (response) => {
      answered = true
      let text = ''
      response.setEncoding('utf8')
      response.on('data', (piece: string) => (text += piece))
      response.on('end', () => {
        sending.destroy()
        resolve([response.statusCode, JSON.parse(text)])
      })
    })
    // The server closes without reading the rest.
    sending.on('error', (error) => void (answered || reject(error)))
    sending.flushHeaders()
    const piece = Buffer.alloc(1_000_000, ' ')
    for (let sent = 0; sent < bytes; sent += piece.length) sending.write(piece)
  })
}
