import { beforeEach, describe, expect, test } from 'vitest'
import { type DepositOptions, depositCredential } from '../src/wallet.ts'
import { expectError, example, startAuthority } from './support.ts'
import { listOf, startWeb, withStatus } from './status-support.ts'
import { MAINTENANCE, startFakeWallet } from './wallet-support.ts'

const authority = await startAuthority()
const { url, received, arrivals, reply } = await startFakeWallet()
const web = await startWeb()
const trust = { roots: [authority.pki.root.certificate], lists: false } as const

/** The one that the example has. */
const EMAIL = 'marcos@example.org'
const sealed = JSON.stringify(await authority.sign(), null, 2)
const deposit = (options: DepositOptions = {}, content: string = sealed) =>
  depositCredential(content, { wallet: { url }, trust, waits: [1, 1, 1], ...options })

beforeEach(() => reply())

describe('What the wallet receives', () => {
  test('The file as it is, for the email that it has, and what the university has decided', async () => {
    expect(await deposit()).toEqual({ status: 'deposited', viewerUrl: 'https://viewer.example.org/x' })
    expect(received).toEqual([
      {
        method: 'POST',
        path: '/europass/wallet/api/v2/credentials',
        query: { userEmail: EMAIL, sendEmail: 'true', createTemporalWallet: 'true' },
        // By the end of its name, the service knows that it is not XML.
        file: { field: '_credential', name: 'credential.jsonld', text: sealed },
      },
    ])
  })

  test('Another email, without telling it and without a temporary wallet', async () => {
    await deposit({ to: 'otra@example.org', wallet: { url, notify: false, temporaryWallet: false } })
    expect(received[0]!.query).toEqual({
      userEmail: 'otra@example.org',
      sendEmail: 'false',
      createTemporalWallet: 'false',
    })
  })

  test('The address of a wallet', async () => {
    await deposit({ to: 'europa.eu/europass/wallet/abc' })
    expect(received[0]!.query).toMatchObject({ walletAddress: 'europa.eu/europass/wallet/abc' })
    expect(received[0]!.query).not.toHaveProperty('userEmail')
  })
})

describe('What is not sent', () => {
  const expectNothingSent = async (code: Parameters<typeof expectError>[1], promise: Promise<unknown>) => {
    await expectError(promise, code)
    expect(received).toEqual([])
  }

  test('One without an email', async () => {
    const credential = example()
    delete (credential.credentialSubject as { contactPoint?: unknown }).contactPoint
    const without = JSON.stringify(await authority.sign({}, credential))
    await expectNothingSent('deposit-without-email', deposit({}, without))
    expect(await deposit({ to: EMAIL }, without)).toMatchObject({ status: 'deposited' })
  })

  test('One without a seal', async () => {
    await expectNothingSent('not-sealed', deposit({}, JSON.stringify(example())))
  })

  test('One that somebody has changed', async () => {
    const changed = sealed.replace(EMAIL, 'otra@example.org')
    expect(changed).not.toBe(sealed)
    await expectNothingSent('deposit-not-valid', deposit({}, changed))
  })

  test('One of which it is not known if it is right', async () => {
    const withoutProofs = JSON.stringify(await authority.sign({ level: 'B' }))
    await expectNothingSent(
      'deposit-not-verified',
      deposit({ trust: { ...trust, offline: true } }, withoutProofs),
    )
  })

  test('One that is revoked, nor one whose list is not there yet', async () => {
    const list = web.address()
    const credential = JSON.stringify(await authority.sign({}, withStatus(list)))
    await expectNothingSent('deposit-not-verified', deposit({}, credential))
    web.publish(list, await authority.sign({ skipChecks: true }, listOf(list, { revoked: [7] })))
    await expectNothingSent('deposit-not-valid', deposit({}, credential))
  })

  test('One with a seal that is not European, to the wallet of Europass', async () => {
    await expectNothingSent('deposit-seal-not-european', deposit({ wallet: {} }))
  })
})

describe('What the wallet answers', () => {
  test('It is being repaired: a 200 is not enough, and it is not worth insisting', async () => {
    reply(MAINTENANCE)
    const error = await expectError(deposit(), 'wallet-unavailable')
    expect(error.message).toContain('mantenimiento')
    expect(received).toHaveLength(1)
  })

  test('It already had it', async () => {
    reply([409, { code: 'CR-0001' }])
    expect(await deposit()).toEqual({ status: 'already-there' })
  })

  test('That email does not have a wallet', async () => {
    reply([204])
    expect(await deposit({ wallet: { url, temporaryWallet: false } })).toEqual({ status: 'without-wallet' })
  })

  test.each([
    [400, 'CR-0007', 'de nivel LT o LTA'],
    [404, 'WL-0003', 'no existe ninguna cartera'],
    // As it answered in October of 2026.
    [500, 'WL-0003', 'no existe ninguna cartera'],
    [400, 'XX-0001', 'HTTP 400 XX-0001 Wrong'],
  ])('It does not want it: %i %s', async (status, code, explained) => {
    reply([status, { code, message: 'Wrong' }])
    expect((await expectError(deposit(), 'wallet-rejected')).message).toContain(explained)
    expect(received).toHaveLength(1)
  })

  test('It fails twice, and then it works', async () => {
    reply([503], [500, { message: 'Unexpected' }])
    expect(await deposit()).toMatchObject({ status: 'deposited' })
    expect(received).toHaveLength(3)
  })

  test('It does not stop failing', async () => {
    reply([503], [503], [503], [503], [503])
    const { message } = await expectError(deposit(), 'wallet-unavailable')
    expect(message).toContain('HTTP 503')
    expect(received).toHaveLength(4)
  })

  test('Each time it waits for longer, or for what the service says', async () => {
    // From the first attempt: what it takes to verify the credential before depends on how busy the computer is.
    const waitsOf = async (waits: number[], headers: Record<string, string>) => {
      reply([503, {}, headers], [503, {}, headers])
      await deposit({ waits })
      const [first, second, third] = arrivals as [number, number, number]
      return [second - first, third - second] as const
    }
    const [one, other] = await waitsOf([200, 800], {})
    expect(one).toBeGreaterThan(190)
    expect(other).toBeGreaterThan(790)
    const [asked] = await waitsOf([30_000, 30_000], { 'retry-after': '0' })
    expect(asked).toBeLessThan(10_000)
  })
})

describe('The data of the student', () => {
  test('They do not go to another address', async () => {
    const other = await startFakeWallet()
    reply([307, '', { location: `${other.url}/api/v2/credentials` }])
    await expectError(deposit(), 'wallet-unavailable')
    expect(other.received).toEqual([])
  })

  test('They are not in an error, neither of the network nor of the service', async () => {
    const nobody = { url: 'http://127.0.0.1:2' }
    const errors = [await expectError(deposit({ wallet: nobody, waits: [] }), 'wallet-unavailable')]
    expect(errors[0]!.message).toContain('ECONNREFUSED')
    reply([400, { code: 'WL-0009', message: `The wallet of ${EMAIL} is closed` }])
    errors.push(await expectError(deposit(), 'wallet-rejected'))
    for (const error of errors) expect(`${error.stack} ${JSON.stringify(error)}`).not.toContain(EMAIL)
  })
})
