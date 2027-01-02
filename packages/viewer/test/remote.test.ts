import { once } from 'node:events'
import { type RequestListener, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeEach, expect, test, vi } from 'vitest'
import { MOST_BYTES } from '../src/api.ts'
import { createRemote } from '../src/server/remote.ts'

const asked: string[] = []
let answer: RequestListener = () => {}
const server = createServer((request, response) => {
  asked.push(request.url!)
  answer(request, response)
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
afterAll(() => {
  server.closeAllConnections()
  server.close()
})
beforeEach(() => {
  asked.length = 0
  answer = (_, response) => void response.end('{"a":"ñ"}')
})

const remote = (options = {}) => createRemote([`${base}/issued/`], options)

test('brings what is in a web that the university has chosen', async () => {
  const brought = await remote().bring(`${base}/issued/8f3a/COM.jsonld?v=2#parte`)
  expect(brought).toEqual({ content: Buffer.from('{"a":"ñ"}') })
  expect(asked).toEqual(['/issued/8f3a/COM.jsonld?v=2'])
})

test.each([
  ['another web', 'https://example.com/issued/a.jsonld'],
  ['another folder', `${base}/private/a.jsonld`],
  ['a folder whose name starts the same', `${base}/issued-not/a.jsonld`],
  ['the folder over it', `${base}/issued/../private/a.jsonld`],
  ['the folder over it, encoded', `${base}/issued/%2e%2e/private/a.jsonld`],
  // Some servers read these as a slash.
  ['a slash that is encoded', `${base}/issued/..%2fprivate/a.jsonld`],
  ['a backslash that is encoded', `${base}/issued/..%5Cprivate/a.jsonld`],
  ['the same web with another port', 'http://127.0.0.1:1/issued/a.jsonld'],
  ['a name that looks like it', `${base.replace('127.0.0.1', '127.0.0.1.example.com')}/issued/a.jsonld`],
  ['a name and a password', `${base.replace('//', '//ana:secreto@')}/issued/a.jsonld`],
  ['a file of the machine', 'file:///etc/passwd'],
  ['something that is not an address', 'issued/a.jsonld'],
  ['nothing', ''],
])('does not ask for %s', async (_, address) => {
  expect(await remote().bring(address)).toEqual({ refusal: 'address-not-allowed' })
  expect(asked).toEqual([])
})

test('without any web, brings nothing', async () => {
  expect(await createRemote([]).bring(`${base}/issued/a.jsonld`)).toEqual({ refusal: 'address-not-allowed' })
  expect(asked).toEqual([])
})

test('does not go where it is sent', async () => {
  answer = (_, response) => void response.writeHead(302, { location: `${base}/private/a.jsonld` }).end()
  expect(await remote().bring(`${base}/issued/a.jsonld`)).toEqual({ refusal: 'address-failed' })
  expect(asked).toEqual(['/issued/a.jsonld'])
})

test.each([
  [404, 'address-not-found'],
  [410, 'address-not-found'],
  [403, 'address-failed'],
  [500, 'address-failed'],
])('says what has happened: %i', async (status, refusal) => {
  answer = (_, response) => void response.writeHead(status).end('{}')
  expect(await remote().bring(`${base}/issued/a.jsonld`)).toEqual({ refusal })
})

test('does not wait forever', async () => {
  answer = (_, response) => void response.write('{')
  expect(await remote({ timeLimit: 100 }).bring(`${base}/issued/a.jsonld`)).toEqual({
    refusal: 'address-failed',
  })
})

test('says that nobody answers', async () => {
  const closed = createRemote(['http://127.0.0.1:1/'])
  expect(await closed.bring('http://127.0.0.1:1/a.jsonld')).toEqual({ refusal: 'address-failed' })
})

test('stops reading what is bigger than any credential', async () => {
  answer = (_, response) => void response.end(Buffer.alloc(MOST_BYTES + 1, ' '))
  expect(await remote().bring(`${base}/issued/a.jsonld`)).toEqual({ refusal: 'too-big' })
})

test('does not ask for many at the same time', async () => {
  const open: (() => void)[] = []
  answer = (_, response) => void open.push(() => response.end('{}'))
  const busy = remote({ most: 2 })
  const first = [1, 2].map((number) => busy.bring(`${base}/issued/${number}`))
  await vi.waitFor(() => expect(open).toHaveLength(2))
  expect(await busy.bring(`${base}/issued/3`)).toEqual({ refusal: 'busy' })
  for (const end of open) end()
  expect(await Promise.all(first)).toEqual([1, 2].map(() => ({ content: Buffer.from('{}') })))
  answer = (_, response) => void response.end('{}')
  expect(await busy.bring(`${base}/issued/3`)).toEqual({ content: Buffer.from('{}') })
})
