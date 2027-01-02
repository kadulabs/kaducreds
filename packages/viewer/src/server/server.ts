import { type IncomingMessage, type Server, type ServerResponse, createServer } from 'node:http'
import type { Institution } from 'kaducreds'
import { MOST_BYTES, type Refusal, type Viewer } from '../api.ts'
import type { Checker } from './checker.ts'
import type { PageFile } from './page-files.ts'
import type { Brought, Remote } from './remote.ts'

export interface ServerOptions {
  checker: Checker
  remote: Remote
  /** The compiled page, by its path. */
  files: ReadonlyMap<string, PageFile>
  institution?: Institution | undefined
}

/** The credential is of a stranger: nothing of it can be a program, nor ask anything to anybody. */
const PAGE_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  // The pictures of a credential are inside it.
  "img-src 'self' data:",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ')
/** An SVG can have programs inside, that would run if somebody opened it alone. */
const IMAGE_POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; sandbox"
const HEADERS = {
  'content-security-policy': PAGE_POLICY,
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
}

const STATUS: Record<Refusal, number> = {
  'not-json': 400,
  'not-a-credential': 400,
  'too-deep': 400,
  'too-big': 413,
  busy: 503,
  'too-long': 504,
  failed: 500,
  'address-not-allowed': 403,
  'address-not-found': 404,
  'address-failed': 502,
}

/** Much longer than any address of a credential. */
const LONGEST_ADDRESS = 4000

/** The page, and who checks the credentials. Nothing of them is kept, nor written in the records. */
export function createViewer({ checker, remote, files, institution }: ServerOptions): Server {
  const style = institution?.color ? `:root:root {\n  --brand: ${institution.color};\n}\n` : ''
  const viewer: Viewer = institution
    ? {
        institution: {
          name: institution.name,
          website: institution.website,
          ...(institution.logo && { logo: { forDark: institution.logo.forDark } }),
        },
      }
    : {}
  const answers: Record<string, PageFile> = {
    '/healthz': { type: 'text/plain; charset=utf-8', content: 'ok', cache: 'no-store' },
    '/api/viewer': {
      type: 'application/json; charset=utf-8',
      content: JSON.stringify(viewer),
      cache: 'no-cache',
    },
    '/brand/style.css': { type: 'text/css; charset=utf-8', content: style, cache: 'no-cache' },
    ...(institution?.logo && {
      '/brand/logo': {
        type: isPng(institution.logo.image) ? 'image/png' : 'image/svg+xml',
        content: institution.logo.image,
        cache: 'no-cache',
        policy: IMAGE_POLICY,
      },
    }),
  }

  /** What is sent to each of these addresses says which credential is. */
  const finders: Record<string, (request: IncomingMessage) => Promise<Brought>> = {
    '/api/checks': async (request) => {
      const content = await readBody(request, MOST_BYTES)
      return content ? { content } : { refusal: 'too-big' }
    },
    '/api/addresses': async (request) => {
      const address = await readBody(request, LONGEST_ADDRESS)
      return address ? remote.bring(address.toString()) : { refusal: 'address-not-allowed' }
    },
  }

  const server = createServer((request, response) => {
    answer(request, response).catch(() => {
      // Who was sending it has gone.
      response.destroy()
    })
  })
  // To send twenty megabytes from a phone.
  server.requestTimeout = 120_000
  return server

  async function answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const path = (request.url ?? '/').replace(/[?#].*$/s, '')
    const isReading = request.method === 'GET' || request.method === 'HEAD'
    const find = Object.hasOwn(finders, path) ? finders[path] : undefined
    if (find) {
      if (request.method === 'POST') return check(request, await find(request), response)
      return send(response, 405, { type: 'text/plain; charset=utf-8', content: '' }, { allow: 'POST' })
    }
    const file = Object.hasOwn(answers, path) ? answers[path] : files.get(path === '/' ? '/index.html' : path)
    if (!file) return send(response, 404, { type: 'text/plain; charset=utf-8', content: 'No existe.' })
    if (!isReading)
      return send(response, 405, { type: 'text/plain; charset=utf-8', content: '' }, { allow: 'GET, HEAD' })
    return send(response, 200, file, {}, request.method === 'HEAD')
  }

  async function check(request: IncomingMessage, found: Brought, response: ServerResponse): Promise<void> {
    const result = 'content' in found ? await checker.check(found.content) : found
    if ('checked' in result)
      return send(response, 200, {
        type: 'application/json; charset=utf-8',
        content: result.checked,
        cache: 'no-store',
      })
    const { refusal } = result
    send(
      response,
      STATUS[refusal],
      {
        type: 'application/json; charset=utf-8',
        content: JSON.stringify({ refusal }),
        cache: 'no-store',
      },
      // What was left to arrive is not read.
      request.complete ? {} : { connection: 'close' },
    )
  }
}

function send(
  response: ServerResponse,
  status: number,
  { type, content, cache = 'no-store', policy }: PageFile,
  headers: Record<string, string> = {},
  withoutContent = false,
): void {
  response.writeHead(status, {
    ...HEADERS,
    ...(policy && { 'content-security-policy': policy }),
    'content-type': type,
    'content-length': Buffer.byteLength(content),
    'cache-control': cache,
    ...headers,
  })
  response.end(withoutContent ? undefined : content)
}

/** `undefined` if it is bigger than that. */
async function readBody(request: IncomingMessage, most: number): Promise<Buffer | undefined> {
  if (Number(request.headers['content-length']) > most) return undefined
  const pieces: Buffer[] = []
  let size = 0
  for await (const piece of request as AsyncIterable<Buffer>) {
    size += piece.length
    if (size > most) return undefined
    pieces.push(piece)
  }
  return Buffer.concat(pieces)
}

const isPng = (image: Uint8Array): boolean => image[0] === 0x89
