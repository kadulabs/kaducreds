import { X509Certificate, createPrivateKey } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import * as x509 from '../src/x509.ts'
import { describe, expect, onTestFinished, test } from 'vitest'
import { OID } from '../src/algorithms.ts'
import { type Certificate, derOf } from '../src/certificates.ts'
import { softwareKey } from '../src/keys/key.ts'
import { seal } from '../src/seal/jades.ts'
import { type Identity, createTestPki, issueCertificate } from '../src/test-seal/pki.ts'
import type { EuropeanLists, TrustService } from '../src/trust/european-lists.ts'
import { type VerifyOptions, verifyCredential } from '../src/verify.ts'
import { example, startAuthority } from './support.ts'

const authority = await startAuthority()
const { pki, services, sign, verify, keyOf } = authority

const UNIVERSITY = 'C=ES, O=Universidad de Ejemplo, 2.5.4.97=VATES-Q0000000J, CN=Universidad de Ejemplo'
const authorityExtensions = (pathLength?: number): x509.Extension[] => [
  new x509.BasicConstraintsExtension(true, pathLength, true),
  new x509.KeyUsagesExtension(x509.KeyUsageFlags.keyCertSign | x509.KeyUsageFlags.cRLSign, true),
]
const revocationExtensions = [new x509.AuthorityInfoAccessExtension({ ocsp: [`${services.base}/ocsp`] })]

/** Seal with a key and the certificates of the way, that the seal carries inside: whoever seals puts what they want. */
async function sealWith(identity: Identity, others: readonly Certificate[] = []) {
  const key = await softwareKey('test', identity.key, [identity.certificate, ...others, pki.root.certificate])
  const document = await seal(example(), { key, level: 'B' })
  const [signature] = document.signatures
  const xVals = others.map((one) => ({ x509Cert: { val: derOf(one).toString('base64') } }))
  const etsiU = xVals.length > 0 ? [Buffer.from(JSON.stringify({ xVals })).toString('base64url')] : []
  return { ...document, signatures: [{ ...signature!, header: { etsiU } }] }
}

describe('who can seal in the name of a university', () => {
  test('not somebody with a certificate of their own, that uses it as if they were an authority', async () => {
    const person = await issueCertificate(pki.root, { subject: 'C=ES, CN=Marcos Ejemplo Ejemplo' })
    const fake = await issueCertificate(person, { subject: UNIVERSITY, extensions: revocationExtensions })
    // The signature and the names are right. Only one thing is wrong: a person is not an authority.
    const [issuer, issued] = [person, fake].map(({ certificate }) => new X509Certificate(derOf(certificate)))
    expect(issued!.checkIssued(issuer!) && issued!.verify(issuer!.publicKey)).toBe(true)

    const { result, checks } = await verify(await sealWith(fake, [person.certificate]))
    expect(result).toBe('rejected')
    expect(checks.seal.code).toBe('untrusted')
    expect(checks.issuer.code).toBe('not-proven')
  })

  test('nor somebody that has made an authority with the same name', async () => {
    const other = await createTestPki(services.base)
    const { checks } = await verify(await sealWith(other.seal, [other.root.certificate]))
    expect(checks.seal.code).toBe('untrusted')
  })

  test('and nobody visits the addresses that the certificate of a stranger gives', async () => {
    let visits = 0
    const server = createServer((_incoming, response) => {
      visits++
      response.end()
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    onTestFinished(() => void server.close())
    const other = await createTestPki(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)

    const document = await sealWith(other.seal, [other.root.certificate])
    expect((await verify(document)).checks.seal.code).toBe('untrusted')
    expect(visits).toBe(0)
    // The same one, for somebody that trusts in that authority: now it does ask.
    await verify(document, { roots: [other.root.certificate] })
    expect(visits).toBeGreaterThan(0)
  })

  test('an authority in the middle can', async () => {
    const middle = await issueCertificate(pki.root, {
      subject: 'C=ES, CN=AUTORIDAD INTERMEDIA',
      extensions: [...authorityExtensions(0), ...revocationExtensions],
    })
    const certified = await issueCertificate(middle, {
      subject: UNIVERSITY,
      extensions: revocationExtensions,
    })
    const { checks } = await verify(await sealWith(certified, [middle.certificate]))
    // It is trusted. The test service only answers for its root, so the revocation cannot be known.
    expect(checks.seal).toMatchObject({
      code: 'revocation-unknown',
      details: { trust: { kind: 'configuration' } },
    })
  })

  test('but not one below it, if its own authority does not let it', async () => {
    const middle = await issueCertificate(pki.root, {
      subject: 'C=ES, CN=AUTORIDAD INTERMEDIA',
      extensions: authorityExtensions(0),
    })
    const below = await issueCertificate(middle, {
      subject: 'C=ES, CN=AUTORIDAD SIN PERMISO',
      extensions: authorityExtensions(),
    })
    const certified = await issueCertificate(below, { subject: UNIVERSITY })
    const { checks } = await verify(await sealWith(certified, [below.certificate, middle.certificate]))
    expect(checks.seal.code).toBe('untrusted')
  })

  test('a credential of a university sealed by another one is rejected', async () => {
    const other = await issueCertificate(pki.root, {
      subject: 'C=ES, O=Otra Universidad, 2.5.4.97=VATES-Q9999999Z, CN=Otra Universidad',
      extensions: revocationExtensions,
    })
    const { result, checks } = await verify(await sealWith(other))
    expect(result).toBe('rejected')
    expect(checks.seal.state).toBe('ok')
    expect(checks.issuer).toEqual({
      state: 'failed',
      code: 'different',
      details: { issuer: 'Universidad de Ejemplo', seal: 'Otra Universidad' },
    })
  })
})

describe('the name of who issues it', () => {
  const issuerOf = async (legalName: Record<string, string>, organization = 'Academia Inventada') => {
    // It is right: it says the number of the one that seals it.
    const sealer = await issueCertificate(pki.root, {
      subject: `C=ES, O=${organization}, 2.5.4.97=VATES-Q0000000J, CN=Sello`,
      extensions: revocationExtensions,
    })
    // It is in some places, and it has to be the same one in all of them.
    const text = JSON.stringify(example(), (name, value: unknown) =>
      name === 'legalName' ? legalName : value,
    )
    const sealed = await seal(JSON.parse(text), { key: await keyOf(sealer), level: 'B' })
    const { result, checks } = await verify(sealed)
    return { result, ...checks.issuer }
  }

  test('cannot be the one of another organisation, with the number of who seals it', async () => {
    expect(await issuerOf({ es: 'Universidad de Ejemplo', en: 'Example University' })).toEqual({
      result: 'undetermined',
      state: 'unknown',
      code: 'other-name',
      details: { issuer: 'Universidad de Ejemplo', seal: 'Academia Inventada' },
    })
  })

  test.each([
    [{ es: 'Universidad de Ejemplo', en: 'Example University' }, 'UNIVERSIDAD DE EJEMPLO'],
    [{ es: 'Universitat de València. Estudi General' }, 'Universitat de Valencia'],
    [{ es: 'Universidad de Ejemplo' }, 'Universidad de Ejemplo (UEJ)'],
  ])('can be a little different: %j and %s', async (legalName, organization) => {
    expect(await issuerOf(legalName, organization)).toMatchObject({ result: 'verified', code: 'same' })
  })

  test('is not the same one because it is inside the other', async () => {
    expect(await issuerOf({ es: 'Universidad de Ejemplo, con ACME' }, 'ACME')).toMatchObject({
      code: 'other-name',
    })
  })
})

describe('revoked and expired certificates', () => {
  const days = (count: number): Date => new Date(Date.now() + count * 24 * 60 * 60 * 1000)
  const whenRevoked = async (since: Date, check: () => Promise<void>): Promise<void> => {
    services.revoke(pki.seal.certificate, since)
    try {
      await check()
    } finally {
      services.restore(pki.seal.certificate)
    }
  }

  test('revoked before sealing: it is rejected', async () => {
    const document = await sign({ level: 'T' })
    await whenRevoked(days(-0.5), async () => {
      expect((await verify(document)).checks.seal.code).toBe('revoked')
    })
  })

  test('revoked after sealing: a timestamp proves that it was right, and without it, nothing does', async () => {
    const [withTimestamp, without] = [await sign({ level: 'T' }), await sign({ level: 'B' })]
    const now = days(2)
    await whenRevoked(days(1), async () => {
      const { result, checks } = await verify(withTimestamp, { now })
      expect(result).toBe('verified')
      expect(checks.seal.details.revocation?.revokedSince).toBeInstanceOf(Date)
      expect((await verify(without, { now })).checks.seal.code).toBe('revoked')
    })
  })

  test('the certificate expires, and the seal is still right if a timestamp proves when it was made', async () => {
    const now = days(1000)
    expect(pki.seal.certificate.notAfter < now).toBe(true)
    const { result, checks } = await verify(await sign(), { now, offline: true })
    expect([result, checks.seal.code]).toEqual(['verified', 'sealed'])
    const withoutProof = await verify(await sign({ level: 'B' }), { now })
    expect(withoutProof.checks.seal.code).toBe('certificate-expired')
  })

  test('a date that somebody writes by hand proves nothing', async () => {
    // Sealed with a certificate that had already expired, and saying that it was before.
    const expired = await issueCertificate(pki.root, {
      subject: UNIVERSITY,
      extensions: revocationExtensions,
      days: [-20, -10],
    })
    const document = await seal(example(), { key: await keyOf(expired), level: 'B', date: days(-15) })
    expect((await verify(document)).checks.seal.code).toBe('certificate-expired')
    // Not even with a timestamp: it has the date of today.
    const { timestampUrl } = services
    const later = await seal(example(), {
      key: await keyOf(expired),
      level: 'T',
      timestampUrl,
      date: days(-15),
    })
    expect((await verify(later)).checks.seal.code).toBe('certificate-expired')
  })

  test('the timestamps of a service in which nobody trusts do not count', async () => {
    const stranger = await startAuthority()
    const document = await sign({ level: 'T', timestampUrl: stranger.services.timestampUrl })
    const { checks } = await verify(document)
    expect(checks.seal.details.timestamps).toMatchObject([{ valid: true, trusted: false }])
    expect(checks.seal.details.sealedAt).toBeUndefined()
  })
})

describe('the European lists', () => {
  const service = (kind: TrustService['kind'], certificate: Certificate, inForce = true): TrustService => ({
    kind,
    provider: 'Prestador de Ejemplo',
    name: `Servicio de ${kind}`,
    certificates: [certificate],
    states: [
      { inForce: true, since: new Date('2020-01-01') },
      { inForce, since: new Date('2021-01-01') },
    ],
  })
  const listsOf = (...found: TrustService[]): EuropeanLists => ({
    country: async (code) =>
      code === 'ES' ? { url: 'https://example.org/es.xml', services: found } : undefined,
  })
  const root = pki.root.certificate
  const verifyWith = (document: object, lists: EuropeanLists, options: VerifyOptions = {}) =>
    verifyCredential(document, { lists, ...options })

  test('a provider of the list of its country is trusted', async () => {
    const lists = listsOf(service('certificates', root), service('timestamps', pki.timestamps.certificate))
    const { result, checks } = await verifyWith(await sign(), lists)
    expect(result).toBe('verified')
    expect(checks.seal.details.trust).toEqual({
      kind: 'european-list',
      country: 'ES',
      provider: 'Prestador de Ejemplo',
      service: 'Servicio de certificates',
    })
    expect(checks.seal.details.sealedAt).toBeInstanceOf(Date)
  })

  test('each service is only for its purpose', async () => {
    const { checks } = await verifyWith(await sign(), listsOf(service('timestamps', root)))
    expect(checks.seal.code).toBe('untrusted')
  })

  test('a service that is no longer authorized is not trusted', async () => {
    const { result, checks } = await verifyWith(await sign(), listsOf(service('certificates', root, false)))
    expect([result, checks.seal.code]).toEqual(['rejected', 'service-withdrawn'])
  })

  test('an authority of another country is not in the list', async () => {
    const lists: EuropeanLists = { country: async () => undefined }
    expect((await verifyWith(await sign(), lists)).checks.seal.code).toBe('untrusted')
  })

  test('a qualified certificate of a person does not seal in the name of a university', async () => {
    const oid = (value: string): string => {
      const parts = value.split('.').map(Number)
      const bytes = parts.slice(2).flatMap((part) => {
        const groups = [part & 0x7f]
        for (let rest = part >> 7; rest > 0; rest >>= 7) groups.unshift((rest & 0x7f) | 0x80)
        return groups
      })
      return der(0x06, Buffer.from([parts[0]! * 40 + parts[1]!, ...bytes]).toString('hex'))
    }
    const der = (tag: number, content: string): string =>
      Buffer.from([tag, content.length / 2]).toString('hex') + content
    const qcType = (kind: string): x509.Extension => {
      const statement = der(0x30, oid('0.4.0.1862.1.6') + der(0x30, oid(kind)))
      const statements = der(0x30, der(0x30, oid('0.4.0.1862.1.1')) + statement)
      return new x509.Extension('1.3.6.1.5.5.7.1.3', false, Buffer.from(statements, 'hex'))
    }
    const lists = listsOf(service('certificates', root))
    const codeOf = async (kind: string): Promise<string> => {
      const identity = await issueCertificate(pki.root, {
        subject: UNIVERSITY,
        extensions: [...revocationExtensions, qcType(kind)],
      })
      const { checks } = await verifyWith(await sealWith(identity), lists)
      expect(checks.seal.details.qualification?.qualified).toBe(true)
      return checks.seal.code
    }
    expect(await codeOf('0.4.0.1862.1.6.1')).toBe('personal-certificate')
    expect(await codeOf('0.4.0.1862.1.6.2')).toBe('sealed')
  })
})

test('the private keys of the test seal are really of its certificates', () => {
  for (const { certificate, key } of [pki.root, pki.seal, pki.ecdsaSeal, pki.timestamps]) {
    const pem = key.export({ format: 'pem', type: 'pkcs8' })
    expect(new X509Certificate(derOf(certificate)).checkPrivateKey(createPrivateKey(pem))).toBe(true)
  }
  expect(pki.timestamps.certificate.getExtension(x509.ExtendedKeyUsageExtension)?.usages).toEqual([
    OID.timeStampingUsage,
  ])
})
