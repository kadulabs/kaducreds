import { beforeEach, describe, expect, test } from 'vitest'
import type { Credential } from '../src/elm/credential.ts'
import type { Level } from '../src/seal/jades.ts'
import { canBeAsked } from '../src/status/check.ts'
import { type Identity, issueCertificate } from '../src/test-seal/pki.ts'
import type { TrustSource } from '../src/trust/trust.ts'
import type { Verification, VerifyOptions } from '../src/verify.ts'
import { checkDeposit } from '../src/wallet.ts'
import { listOf, startWeb, withStatus } from './status-support.ts'
import { expectError, startAuthority, summaryOf } from './support.ts'

const authority = await startAuthority()
const web = await startWeb()
beforeEach(() => void (web.asked.length = 0))

const sealList = (list: object, options = {}) =>
  authority.sign({ skipChecks: true, level: 'B', ...options }, list)

interface Case {
  entry?: object
  list?: Parameters<typeof listOf>[1]
  options?: VerifyOptions
  level?: Level
  /** What is published, if it is not the list as it has to be. */
  publish?: (url: string) => Promise<string | object | undefined> | string | object | undefined
}
async function verify({ entry, list, options, level = 'B', publish }: Case = {}): Promise<Verification> {
  const url = web.address()
  const content = publish ? await publish(url) : await sealList(listOf(url, list))
  if (content !== undefined) web.publish(url, content)
  const credential: Credential = withStatus(url, entry)
  return authority.verify(await authority.sign({ level, skipChecks: true }, credential), options)
}
const statusOf = ({ result, checks: { status } }: Verification) => ({
  result,
  status: [status.state, status.code, status.details.why].filter(Boolean).join(' '),
})

describe('What the list of who issues it says', () => {
  test('It is not revoked', async () => {
    const verification = await verify({ list: { revoked: [6, 8] } })
    expect(verification.result).toBe('verified')
    expect(summaryOf(verification)).toMatchObject({ format: 'ok valid', status: 'ok not-revoked' })
    expect(web.asked).toHaveLength(1)
  })

  test('It is revoked', async () => {
    expect(statusOf(await verify({ list: { revoked: [7] } }))).toEqual({
      result: 'rejected',
      status: 'failed revoked',
    })
  })

  test('It is suspended', async () => {
    const purpose = { statusPurpose: 'suspension' }
    const list = { revoked: [7], subject: purpose }
    expect(statusOf(await verify({ entry: purpose, list }))).toEqual({
      result: 'rejected',
      status: 'failed suspended',
    })
  })

  test('A list can be of some things at the same time', async () => {
    const list = { revoked: [7], subject: { statusPurpose: ['suspension', 'revocation'] } }
    expect(statusOf(await verify({ list })).status).toBe('failed revoked')
  })

  test('It is asked once for many credentials', async () => {
    const url = web.address()
    web.publish(url, await sealList(listOf(url)))
    const document = await authority.sign({ level: 'B' }, withStatus(url))
    const all = await Promise.all([1, 2, 3].map(() => authority.verify(document)))
    expect(all.map(({ result }) => result)).toEqual(['verified', 'verified', 'verified'])
    expect(web.asked).toHaveLength(1)
  })
})

/** Another one with a real seal. */
const sealOf = (name: string, number: string): Promise<Identity> =>
  issueCertificate(authority.pki.root, {
    subject: `C=ES, O=${name}, 2.5.4.97=VATES-${number}, CN=Sello`,
    extensions: authority.pki.seal.certificate.extensions.filter(({ type }) => type === '1.3.6.1.5.5.7.1.1'),
  })
const another = await sealOf('Academia Inventada', 'B00000000')
const renewed = await sealOf('UNIVERSIDAD DE EJEMPLO', 'Q0000000J')

describe('Nobody says that it is right if the list', () => {
  test.each<[string, string, Case]>([
    ['is not there', 'list-unavailable', { publish: () => undefined }],
    ['is in another place', 'list-unavailable', { publish: () => 'http://127.0.0.1:1/' }],
    ['is a page of the web', 'list-wrong', { publish: () => '<h1>En obras</h1>' }],
    ['is not sealed', 'list-wrong', { publish: (url) => listOf(url) }],
    [
      'has been changed',
      'list-wrong',
      {
        publish: async (url) => {
          const document = await sealList(listOf(url, { revoked: [7] }))
          const { payload } = await sealList(listOf(url))
          return { ...document, payload }
        },
      },
    ],
    [
      'is sealed by another organisation',
      'list-wrong',
      { publish: async (url) => sealList(listOf(url), { key: await authority.keyOf(another) }) },
    ],
    // Who keeps the web could put an old one, or the one of other credentials.
    ['is another one', 'list-wrong', { list: { list: { id: 'https://example.org/another.jsonld' } } }],
    ['is not one', 'list-wrong', { list: { list: { type: ['VerifiableCredential'] } } }],
    ['is of another thing', 'list-wrong', { list: { subject: { statusPurpose: 'suspension' } } }],
    ['has expired', 'list-wrong', { list: { list: { validUntil: '2026-12-02T00:00:00Z' } } }],
    ['is not valid yet', 'list-wrong', { list: { list: { validFrom: '2999-01-01T00:00:00Z' } } }],
    ['does not get to it', 'list-wrong', { entry: { statusListIndex: '131072' } }],
    ['is not understood', 'list-wrong', { list: { subject: { encodedList: 'u' } } }],
  ])('%s', async (_, why, one) => {
    expect(statusOf(await verify(one))).toEqual({
      result: 'undetermined',
      status: `unknown not-checked ${why}`,
    })
  })

  test('But its seal can be a new one of the same organisation', async () => {
    const publish = async (url: string) => sealList(listOf(url), { key: await authority.keyOf(renewed) })
    expect(statusOf(await verify({ publish })).status).toBe('ok not-revoked')
  })
})

describe('Nobody is asked', () => {
  test('Without a connection', async () => {
    const result = await verify({ level: 'LTA', options: { offline: true } })
    expect(result.checks.status).toMatchObject({
      state: 'unknown',
      code: 'not-checked',
      details: { why: 'offline' },
    })
    expect(web.asked).toEqual([])
  })

  test('If the seal of the credential is not one in which we trust', async () => {
    const url = web.address()
    const document = await authority.sign({ level: 'B' }, withStatus(url))
    for (const [content, options] of [
      [document, { roots: [] }],
      [withStatus(url), {}],
      [{ ...document, payload: document.payload.replaceAll('Marcos', 'Marcas') }, {}],
    ] as const) {
      const { result, checks } = await authority.verify(content, options)
      expect(result).toBe('rejected')
      expect(checks.status).toMatchObject({ state: 'info', details: { why: 'seal-not-trusted' } })
    }
    expect(web.asked).toEqual([])
  })

  test('If it says it in a way that is not known', async () => {
    for (const entry of [{ statusPurpose: 'message' }, { type: ['CredentialStatus'] }, { statusSize: 2 }]) {
      const { checks } = await verify({ entry })
      expect(checks.status).toMatchObject({ state: 'unknown', details: { why: 'type-unknown' } })
    }
    expect(web.asked).toEqual([])
  })

  test('In an address that is not for that', () => {
    const european = { kind: 'european-list', country: 'ES', provider: '…' } as unknown as TrustSource
    const own = { kind: 'configuration', name: '…' } as unknown as TrustSource
    for (const url of [
      'http://example.org/a',
      'file:///etc/passwd',
      'ftp://example.org/a',
      'a',
      '',
      undefined,
    ])
      for (const trust of [european, own]) expect(canBeAsked(url, trust), String(url)).toBe(false)
    // A real seal cannot make this machine ask itself. The one of who is testing, yes.
    expect(canBeAsked('http://127.0.0.1:8000/a', european)).toBe(false)
    expect(canBeAsked('http://127.0.0.1:8000/a', own)).toBe(true)
    expect(canBeAsked('https://example.org/a', european)).toBe(true)
  })
})

test('One that is revoked is not delivered', async () => {
  const trust = { roots: [authority.pki.root.certificate], lists: false as const }
  const wallet = { url: 'http://localhost:1' }
  const url = web.address()
  const document = await authority.sign({}, withStatus(url))
  await expectError(checkDeposit(document, { wallet, trust, to: 'a@example.org' }), 'deposit-not-verified')
  const other = web.address()
  web.publish(other, await sealList(listOf(other, { revoked: [7] })))
  const revoked = await authority.sign({}, withStatus(other))
  await expectError(checkDeposit(revoked, { wallet, trust, to: 'a@example.org' }), 'deposit-not-valid')
})

test('A list that has just been published is good, even if the clock of who looks at it is a bit behind', async () => {
  const inAMinute = new Date(Date.now() + 60_000).toISOString()
  const { status } = (await verify({ list: { list: { validFrom: inAMinute } } })).checks
  expect(status.code).toBe('not-revoked')
})
