import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll } from 'vitest'
import type { Credential } from '../src/elm/credential.ts'
import { STATUS_CONTEXT } from '../src/elm/validate.ts'
import { encodeList } from '../src/status/bits.ts'
import { example } from './support.ts'

export const university = {
  name: 'Universidad de Ejemplo',
  taxId: 'Q0000000J',
  country: 'ES',
  address: 'Plaza Mayor, 1, 28000 Madrid',
  website: 'https://example.org',
}

export interface Web {
  /** The address of something new: what is brought is kept for some minutes. */
  address(): string
  publish(url: string, content: string | object): void
  /** What somebody has asked for. */
  asked: string[]
}

/** The web of a university, in this machine. */
export async function startWeb(): Promise<Web> {
  const pages = new Map<string, string>()
  const asked: string[] = []
  const server = createServer(({ url = '' }, response) => {
    asked.push(url)
    const page = pages.get(url)
    if (page?.startsWith('http')) response.writeHead(302, { location: page }).end()
    else if (page === undefined) response.writeHead(404).end('<h1>No existe</h1>')
    else response.end(page)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  afterAll(() => server.close())
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  let count = 0
  return {
    asked,
    address: () => `${base}/status-${++count}.jsonld`,
    publish: (url, content) =>
      pages.set(new URL(url).pathname, typeof content === 'string' ? content : JSON.stringify(content)),
  }
}

export async function temporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'kaducreds-status-'))
  afterAll(() => rm(directory, { recursive: true }))
  return directory
}

/** The example, saying where to ask for it. */
export function withStatus(url: string, changes: object = {}): Credential {
  const credential = example()
  return {
    ...credential,
    '@context': [...[credential['@context']].flat(), STATUS_CONTEXT],
    credentialStatus: {
      id: `${url}#7`,
      type: ['CredentialStatus', 'BitstringStatusListEntry'],
      statusPurpose: 'revocation',
      statusListIndex: '7',
      statusListCredential: url,
      ...changes,
    },
  }
}

interface ListChanges {
  /** The positions that are revoked. */
  revoked?: readonly number[]
  list?: object
  subject?: object
}
export const listOf = (url: string, { revoked = [], list = {}, subject = {} }: ListChanges = {}): object => ({
  '@context': ['https://www.w3.org/ns/credentials/v2'],
  id: url,
  type: ['VerifiableCredential', 'BitstringStatusListCredential'],
  issuer: { id: 'https://example.org', name: 'Universidad de Ejemplo' },
  validFrom: '2026-12-01T00:00:00Z',
  credentialSubject: {
    id: `${url}#list`,
    type: 'BitstringStatusList',
    statusPurpose: 'revocation',
    encodedList: encodeList(revoked, 131_072),
    ...subject,
  },
  ...list,
})
