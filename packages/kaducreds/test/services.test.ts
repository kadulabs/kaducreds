import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeEach, describe, expect, test } from 'vitest'
import { OID } from '../src/algorithms.ts'
import { type Certificate, completeChain, normalizeSerial } from '../src/certificates.ts'
import { request } from '../src/http.ts'
import { askRevocation, proveChain } from '../src/seal/revocation.ts'
import { checkTimestamp, requestTimestamp } from '../src/seal/timestamp.ts'
import { type Identity, createTestPki, issueCertificate } from '../src/test-seal/pki.ts'
import { ocspAnswer, revocationList, timestampAnswer } from '../src/test-seal/services.ts'
import * as x509 from '../src/x509.ts'
import { expectError } from './support.ts'

// Services that answer what each test wants, to see what is done with an answer that is not right.

type Answer = (body: Buffer) => Uint8Array | Promise<Uint8Array>
let answers: Record<string, Answer> = {}
let requests: string[] = []
/** How many requests fail before the first answer. */
let failures = 0
const server = createServer(async (incoming, response) => {
  const path = incoming.url!
  requests.push(path)
  const body = Buffer.concat(await incoming.toArray())
  const answer = failures-- > 0 ? undefined : answers[path]
  if (answer) response.writeHead(200).end(await answer(body))
  else response.writeHead(503).end('closed')
})
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
afterAll(() => {
  server.closeAllConnections()
  server.close()
})
beforeEach(() => {
  answers = {}
  requests = []
  failures = 0
})

const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
const pki = await createTestPki(base)
const [certificate, root] = [pki.seal.certificate, pki.root.certificate]
const usage = (oid: string): x509.Extension => new x509.ExtendedKeyUsageExtension([oid], true)
const DAY = 24 * 60 * 60 * 1000

describe('timestamps', () => {
  const url = `${base}/timestamps`
  const data = Buffer.from('a signature')
  const ask = () => requestTimestamp(url, data, { retryAfter: [1, 1] })

  test('one that is right says when, and who signs it', async () => {
    answers['/timestamps'] = (body) => timestampAnswer(pki.timestamps, body)
    const { date, certificate: signer, token } = await ask()
    expect(Math.abs(date.getTime() - Date.now())).toBeLessThan(5000)
    expect(signer.subject).toBe(pki.timestamps.certificate.subject)
    expect(checkTimestamp(token, data).date).toEqual(date)
  })

  test('it asks again if the service cuts, and then it gives up', async () => {
    const error = await expectError(ask(), 'timestamp-service-failed')
    expect(error.message).toContain('HTTP 503: closed')
    expect(requests).toHaveLength(3)

    // The second time it answers.
    failures = 1
    answers['/timestamps'] = (body) => timestampAnswer(pki.timestamps, body)
    expect(await ask()).toMatchObject({ date: expect.any(Date) })
    expect(requests).toHaveLength(5)
  })

  test('the answer to another question is not accepted', async () => {
    let first: Uint8Array | undefined
    answers['/timestamps'] = (body) => (first ??= timestampAnswer(pki.timestamps, body))
    await ask()
    expect((await expectError(ask(), 'timestamp-not-valid')).message).toContain('nonce')
    const other = requestTimestamp(url, Buffer.from('another signature'), { retryAfter: [] })
    expect((await expectError(other, 'timestamp-not-valid')).message).toContain('messageImprint')
  })

  test('any certificate cannot give timestamps, only one that is for that', async () => {
    answers['/timestamps'] = (body) => timestampAnswer(pki.seal, body)
    expect((await expectError(ask(), 'timestamp-not-valid')).message).toContain('extendedKeyUsage')
  })

  test('nor one that has expired', async () => {
    const expired = await issueCertificate(pki.root, {
      subject: 'CN=Expired',
      extensions: [usage(OID.timeStampingUsage)],
      days: [-20, -10],
    })
    answers['/timestamps'] = (body) => timestampAnswer(expired, body)
    expect((await expectError(ask(), 'timestamp-not-valid')).message).toContain('genTime')
  })

  test('changing a single byte of its content or of its signature breaks it', async () => {
    answers['/timestamps'] = (body) => timestampAnswer(pki.timestamps, body)
    const { token } = await ask()
    // The date is in the content, and the last bytes are the signature.
    const year = token.indexOf(`${new Date().getUTCFullYear()}`)
    for (const position of [year + 3, token.length - 1]) {
      const changed = Buffer.from(token)
      changed[position]! ^= 1
      await expectError((async () => checkTimestamp(changed, data))(), 'timestamp-not-valid')
    }
  })

  test('what is not a timestamp says so', async () => {
    answers['/timestamps'] = () => Buffer.from('<html>')
    expect((await expectError(ask(), 'timestamp-service-failed')).message).toContain('RFC 3161')
    await expectError((async () => checkTimestamp(Buffer.from('nothing'), data))(), 'timestamp-not-valid')
  })
})

describe('if a certificate is revoked', () => {
  const revoked = new Map([[normalizeSerial(certificate.serialNumber), new Date('2026-01-02T00:00:00Z')]])
  const askOcsp = (options: Parameters<typeof ocspAnswer>[2], authority: Identity = pki.root): void => {
    answers['/ocsp'] = (body) => ocspAnswer(authority, body, options)
  }
  const expectUnknown = async (reason: string): Promise<void> => {
    const error = await expectError(askRevocation(certificate, root), 'revocation-unavailable')
    expect(error.message).toContain(reason)
  }

  test('the authority answers with OCSP', async () => {
    askOcsp({})
    expect(await askRevocation(certificate, root)).toMatchObject({ kind: 'ocsp' })
    askOcsp({ revoked })
    const { revokedSince } = await askRevocation(certificate, root)
    expect(revokedSince).toEqual(new Date('2026-01-02T00:00:00Z'))
  })

  test('if it does not answer, its list is used', async () => {
    answers['/root.crl'] = () => revocationList(pki.root, new Map())
    expect(await askRevocation(certificate, root)).toMatchObject({ kind: 'crl' })
    expect((await askRevocation(certificate, root)).revokedSince).toBeUndefined()
    answers['/root.crl'] = () => revocationList(pki.root, revoked)
    expect((await askRevocation(certificate, root)).revokedSince).toEqual(new Date('2026-01-02T00:00:00Z'))
    expect(requests.slice(0, 2)).toEqual(['/ocsp', '/root.crl'])
  })

  test('without any of the two, it is not known, and it says why', async () => {
    await expectUnknown(`OCSP ${base}/ocsp: `)
    await expectUnknown('HTTP 503: closed')
  })

  test('the answer of another authority is worth nothing', async () => {
    const other = await createTestPki(base)
    askOcsp({}, other.root)
    answers['/root.crl'] = () => revocationList(other.root, new Map())
    await expectUnknown('signature')
  })

  test('the authority can give the task to somebody else, but only on purpose', async () => {
    const issue = (extensions: x509.Extension[]) =>
      issueCertificate(pki.root, { subject: 'C=ES, CN=RESPONDEDOR', extensions })
    askOcsp({ delegate: await issue([usage(OID.ocspSigningUsage)]) })
    expect(await askRevocation(certificate, root)).toMatchObject({ kind: 'ocsp' })
    // The owner of any other certificate of the same authority could say that theirs is not revoked.
    askOcsp({ delegate: await issue([]) })
    await expectUnknown('signature')
  })

  test('an old answer does not say how it is today', async () => {
    askOcsp({ moment: new Date(Date.now() - 3 * DAY) })
    await expectUnknown('nextUpdate')
    askOcsp({ moment: new Date(Date.now() + DAY) })
    await expectUnknown('thisUpdate')
  })
})

describe('the chain of our certificate', () => {
  test('the authorities that are missing are downloaded', async () => {
    answers['/root.cer'] = () => Buffer.from(root.toString('pem'))
    expect(await completeChain(certificate, [])).toHaveLength(2)
    answers['/root.cer'] = () => new Uint8Array(root.rawData)
    expect(await completeChain(certificate, [])).toHaveLength(2)
  })

  test('if one cannot be found, it says which one', async () => {
    const chain: Certificate[] = await completeChain(certificate, [])
    expect(chain).toHaveLength(1)
    const error = await expectError(proveChain(chain), 'chain-incomplete')
    expect(error.message).toContain('AUTORIDAD DE PRUEBA')
  })

  test('what is downloaded has to be really its authority', async () => {
    const other = await createTestPki(base)
    answers['/root.cer'] = () => new Uint8Array(other.root.certificate.rawData)
    expect(await completeChain(certificate, [])).toHaveLength(1)
  })
})

test('an answer that never ends does not fill the memory', async () => {
  answers['/large'] = () => Buffer.alloc(2000)
  await expectError(request(`${base}/large`, { maxBytes: 1000 }), 'request-failed')
  expect(await request(`${base}/large`, { maxBytes: 2000 })).toHaveLength(2000)
})
