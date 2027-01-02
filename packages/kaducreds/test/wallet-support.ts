import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll } from 'vitest'

type Reply = readonly [status: number, body?: object | string, headers?: Record<string, string>]

export interface Received {
  method: string
  path: string
  query: Record<string, string>
  file: { field: string; name: string; text: string } | undefined
}

export interface FakeWallet {
  url: string
  received: Received[]
  /** When each one has arrived, in milliseconds. */
  arrivals: number[]
  /** What it answers to the next requests, in order. Without more, that it has kept the credential. */
  reply(...replies: Reply[]): void
}

/** What the Europass wallet answers, without the wallet. It stops when the tests of the file end. */
export async function startFakeWallet(): Promise<FakeWallet> {
  const received: Received[] = []
  const arrivals: number[] = []
  let replies: Reply[] = []
  const server: Server = createServer((request, response) => {
    const pieces: Buffer[] = []
    request.on('data', (piece: Buffer) => pieces.push(piece))
    request.on('end', () => {
      arrivals.push(performance.now())
      const { pathname, searchParams } = new URL(request.url ?? '/', 'http://wallet')
      const body = Buffer.concat(pieces).toString('utf8')
      const part = /name="([^"]+)"; filename="([^"]+)"[\s\S]*?\r\n\r\n([\s\S]*)\r\n--/.exec(body)
      received.push({
        method: request.method ?? '',
        path: pathname,
        query: Object.fromEntries(searchParams),
        file: part ? { field: part[1]!, name: part[2]!, text: part[3]! } : undefined,
      })
      const [status, content, headers] = replies.shift() ?? [200, accepted]
      const isText = typeof content === 'string'
      response.writeHead(status, { 'content-type': isText ? 'text/html' : 'application/json', ...headers })
      response.end(isText ? content : content && JSON.stringify(content))
    })
  })
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  afterAll(() => server.close())
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/europass/wallet`,
    received,
    arrivals,
    reply: (...next) => {
      replies = [...next]
      received.length = 0
      arrivals.length = 0
    },
  }
}

export const accepted = { uuid: 'urn:credential:x', viewerURL: 'https://viewer.example.org/x', title: 'x' }
/** What the service answers, to anything, when it is being repaired. With a 200. */
export const MAINTENANCE: Reply = [200, '<!DOCTYPE html><title>Service Maintenance</title>']
