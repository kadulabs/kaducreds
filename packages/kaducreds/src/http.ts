import { KaducredsError, reasonOf } from './errors.ts'

export interface RequestOptions {
  method?: 'GET' | 'POST'
  body?: string | Uint8Array | URLSearchParams
  type?: string
  accept?: string
  authorization?: string
  /** Milliseconds until it gives up. */
  timeout?: number
  /** A server that never stops sending cannot fill the memory. */
  maxBytes?: number
}

const MEGABYTE = 1024 * 1024

/** Ask an address for something, and get its bytes. It fails if the answer is not a 2xx. */
export async function request(url: string, options: RequestOptions = {}): Promise<Buffer> {
  const {
    method = 'GET',
    body,
    type,
    accept,
    authorization,
    timeout = 20_000,
    maxBytes = 64 * MEGABYTE,
  } = options
  const headers: Record<string, string> = {}
  if (type) headers['content-type'] = type
  if (accept) headers['accept'] = accept
  if (authorization) headers['authorization'] = authorization
  try {
    const response = await fetch(url, {
      method,
      headers,
      signal: AbortSignal.timeout(timeout),
      ...(body === undefined ? {} : { body: body instanceof Uint8Array ? Buffer.from(body) : body }),
    })
    const pieces: Uint8Array[] = []
    let size = 0
    for await (const piece of response.body ?? []) {
      size += piece.byteLength
      if (size > maxBytes) throw new Error(`> ${maxBytes} bytes`)
      pieces.push(piece)
    }
    const content = Buffer.concat(pieces)
    if (!response.ok) throw new HttpStatusError(response.status, content.toString('utf8', 0, 300).trim())
    return content
  } catch (error) {
    throw new KaducredsError('request-failed', { method, url, reason: reasonOf(error) })
  }
}

class HttpStatusError extends Error {
  constructor(status: number, content: string) {
    super(content ? `HTTP ${status}: ${content}` : `HTTP ${status}`)
  }
}
