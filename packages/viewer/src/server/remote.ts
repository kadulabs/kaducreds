import { MOST_BYTES, type Refusal } from '../api.ts'

export type Brought = { content: Uint8Array } | { refusal: Refusal }
/** Who brings the credentials that are in an address. */
export interface Remote {
  bring(address: string): Promise<Brought>
}

export interface RemoteOptions {
  /** Milliseconds. */
  timeLimit?: number
  /** How many at the same time. */
  most?: number
}

/**
 * Only from the webs that the university has chosen, that end in `/`. From any other, a stranger could make this server ask
 * for what only it can see, or for as much as they want.
 */
export function createRemote(
  sources: readonly string[],
  { timeLimit = 20_000, most = 10 }: RemoteOptions = {},
): Remote {
  const allowed = sources.map((source) => new URL(source))
  let running = 0
  return {
    async bring(address) {
      const url = URL.canParse(address) ? new URL(address) : undefined
      if (!url || !allowed.some((source) => isInside(url, source))) return { refusal: 'address-not-allowed' }
      if (running >= most) return { refusal: 'busy' }
      running++
      try {
        return await download(url, timeLimit)
      } catch {
        return { refusal: 'address-failed' }
      } finally {
        running--
      }
    },
  }
}

function isInside(url: URL, source: URL): boolean {
  // `URL` has already followed each `..`, but some servers also read these ones as a slash.
  const isTricky = /%2f|%5c/i.test(url.pathname)
  const isSame = url.origin === source.origin && !url.username && !url.password
  return isSame && !isTricky && url.pathname.startsWith(source.pathname)
}

async function download(url: URL, timeLimit: number): Promise<Brought> {
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), timeLimit)
  try {
    // Who answers could send it to any other place.
    const response = await fetch(url, { redirect: 'manual', signal: stop.signal })
    if (response.status === 404 || response.status === 410) return { refusal: 'address-not-found' }
    if (response.status !== 200) return { refusal: 'address-failed' }
    const pieces: Uint8Array[] = []
    let size = 0
    for await (const piece of response.body ?? []) {
      size += piece.byteLength
      if (size > MOST_BYTES) return { refusal: 'too-big' }
      pieces.push(piece)
    }
    return { content: Buffer.concat(pieces) }
  } finally {
    clearTimeout(timer)
    // What has not been read is not going to be.
    stop.abort()
  }
}
