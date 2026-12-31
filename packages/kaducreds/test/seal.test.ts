import { describe, expect, test } from 'vitest'
import { extendSeal, levels, openSeal, seal } from '../src/seal/jades.ts'
import { componentsOf, example, expectError, startAuthority, summaryOf, withComponents } from './support.ts'

const authority = await startAuthority()
const { pki, services, sign, verify, keyOf } = authority

describe('each level', () => {
  test.for(levels)('%s is verified', async (level) => {
    const verification = await verify(await sign({ level }))
    expect(verification.result).toBe('verified')
    expect(summaryOf(verification)).toEqual({
      format: 'ok valid',
      seal: 'ok sealed',
      issuer: 'ok same',
      validity: 'ok in-force',
      status: 'info without-status',
      accreditation: 'info declared',
    })
    expect(verification.checks.seal.details.level).toBe(level)
  })

  test('LTA is the default one, and it has all that is needed to verify it without a network', async () => {
    const document = await sign()
    expect(componentsOf(document).map((one) => Object.keys(one)[0])).toEqual([
      'sigTst',
      'xVals',
      'rVals',
      'tstVD',
      'arcTst',
    ])
    const { result, checks } = await verify(document, { offline: true })
    expect(result).toBe('verified')
    expect(checks.seal.details.revocation?.embedded).toBe(true)
  })

  test('T needs the network to know if the certificate is revoked, and without it, it does not guess', async () => {
    const { result, checks } = await verify(await sign({ level: 'T' }), { offline: true })
    expect(result).toBe('undetermined')
    expect(checks.seal.code).toBe('revocation-unknown')
  })

  test('B says when it was sealed, but it does not prove it', async () => {
    const { checks } = await verify(await sign({ level: 'B' }))
    expect(checks.seal.details.claimedDate).toBeInstanceOf(Date)
    expect(checks.seal.details.sealedAt).toBeUndefined()
  })

  test('a seal can be taken to a higher level, and what it had does not change', async () => {
    const document = await sign({ level: 'T' })
    const options = { timestampUrl: services.timestampUrl, known: [pki.root.certificate] }
    const extended = await extendSeal(document, { ...options, level: 'LTA' })
    expect(componentsOf(extended).slice(0, 1)).toEqual(componentsOf(document))
    expect(await verify(extended)).toMatchObject({ result: 'verified' })
    // Years later, another timestamp is added before the algorithms of the last one are too old.
    const renewed = await extendSeal(extended, { ...options, level: 'LTA' })
    expect(componentsOf(renewed).filter(({ arcTst }) => arcTst)).toHaveLength(2)
    expect(await verify(renewed, { offline: true })).toMatchObject({ result: 'verified' })
  })
})

test('the sealed credential is the original one, byte by byte', async () => {
  const credential = example()
  expect((await sign({}, credential)).payload).toBe(JSON.stringify(credential))
})

test('it can be sealed with ECDSA', async () => {
  const document = await sign({ key: await keyOf(pki.ecdsaSeal) })
  expect(openSeal(document).algorithm).toBe('ES256')
  expect(await verify(document)).toMatchObject({ result: 'verified' })
})

describe('before sealing', () => {
  test('a credential that is not valid is not sealed', async () => {
    const credential = example()
    delete credential.credentialSubject
    const error = await expectError(sign({}, credential), 'credential-not-valid')
    expect(error.message).toContain('no se ha sellado')
  })

  test('nobody seals a credential of another organisation', async () => {
    const credential = JSON.stringify(example()).replaceAll('Q0000000J', 'Q9999999Z')
    const error = await expectError(sign({}, credential), 'issuer-not-of-the-seal')
    expect(error.message).toContain('VATES-Q0000000J')
  })

  test('nor one that is already sealed', async () => {
    await expectError(sign({}, await sign({ level: 'B' })), 'already-sealed')
  })

  test('nothing is sealed with a revoked certificate', async () => {
    services.revoke(pki.seal.certificate)
    try {
      await expectError(sign(), 'certificate-revoked')
    } finally {
      services.restore(pki.seal.certificate)
    }
  })

  test('nor with a signature that is not of the certificate', async () => {
    const [key, other] = await Promise.all([keyOf(pki.seal), keyOf(pki.timestamps)])
    await expectError(sign({ key: { ...key, sign: other.sign } }), 'signature-not-of-the-seal')
  })

  test('the levels with a timestamp need a service that gives them', async () => {
    const key = await keyOf(pki.seal)
    await expectError(seal(example(), { key, level: 'T' }), 'timestamp-url-missing')
  })
})

describe('after changing something', () => {
  const expectBroken = async (document: object): Promise<void> => {
    const { result, checks } = await verify(document)
    expect(result).toBe('rejected')
    expect(checks.seal.code).toBe('broken')
    // Who sealed another thing did not issue this one.
    expect(checks.issuer.code).toBe('not-proven')
  }

  test('a letter of the credential', async () => {
    const document = await sign()
    expect(document.payload).toContain('Marcos')
    await expectBroken({ ...document, payload: document.payload.replace('Marcos', 'Marcas') })
  })

  test('only its spaces, although it says the same', async () => {
    const document = await sign()
    await expectBroken({ ...document, payload: JSON.stringify(JSON.parse(document.payload), null, 1) })
  })

  test('the signature', async () => {
    const document = await sign({ level: 'B' })
    const other = await sign({ level: 'B' }, { ...example(), id: 'urn:credential:other' })
    const signatures = [{ ...document.signatures[0]!, signature: other.signatures[0]!.signature }]
    await expectBroken({ ...document, signatures })
  })

  test('the timestamp, for the one of another credential', async () => {
    const document = await sign({ level: 'T' })
    const other = await sign({ level: 'T' }, { ...example(), id: 'urn:credential:other' })
    await expectBroken(withComponents(document, componentsOf(other)))
  })

  test('what the last timestamp protects', async () => {
    const document = await sign()
    const components = componentsOf(document).filter(({ tstVD }) => !tstVD)
    await expectBroken(withComponents(document, components))
  })
})

test('a seal that says that it is of one certificate and has another one inside is broken', async () => {
  const key = await keyOf(pki.seal)
  const sealAs = async (thumbprint: string) => {
    const [signature] = (await sign({ level: 'B' })).signatures
    const header = JSON.parse(Buffer.from(signature!.protected, 'base64url').toString())
    const changed = JSON.stringify({ ...header, 'x5t#S256': thumbprint || header['x5t#S256'] })
    const encoded = Buffer.from(changed).toString('base64url')
    const payload = JSON.stringify(example())
    const signed = await key.sign(Buffer.from(`${encoded}.${payload}`))
    return { payload, signatures: [{ protected: encoded, signature: signed.toString('base64url') }] }
  }
  expect(openSeal(await sealAs('')).intact).toBe(true)
  expect(openSeal(await sealAs(Buffer.alloc(32).toString('base64url'))).intact).toBe(false)
})

describe('what is not understood is rejected, and not ignored', () => {
  const expectMalformed = async (change: (header: Record<string, unknown>) => object): Promise<void> => {
    const document = await sign({ level: 'B' })
    const [signature] = document.signatures
    const header = JSON.parse(Buffer.from(signature!.protected, 'base64url').toString())
    const changed = Buffer.from(JSON.stringify(change(header))).toString('base64url')
    const { result, checks } = await verify({
      ...document,
      signatures: [{ ...signature!, protected: changed }],
    })
    expect(result).toBe('rejected')
    expect(checks.seal.code).toBe('malformed')
  }

  test('an algorithm that is not a signature', async () => {
    await expectMalformed((header) => ({ ...header, alg: 'none' }))
    await expectMalformed((header) => ({ ...header, alg: 'HS256' }))
  })

  test('something that who signed marked as critical', async () => {
    await expectMalformed((header) => ({ ...header, crit: ['b64', 'sigD'] }))
  })

  test('a seal without its certificate', async () => {
    await expectMalformed(({ x5c: _x5c, ...header }) => header)
  })

  test('several signatures: only the first one would be checked', async () => {
    const document = await sign({ level: 'B' })
    const { checks } = await verify({ ...document, signatures: [document.signatures[0], {}] })
    expect(checks.seal.code).toBe('malformed')
  })
})
