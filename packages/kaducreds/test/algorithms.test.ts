import { generateKeyPairSync, sign } from 'node:crypto'
import { expect, test } from 'vitest'
import { sealAlgorithmFor, signWith, toJwsSignature, verifyJws } from '../src/algorithms.ts'
import { createTestPki } from '../src/test-seal/pki.ts'
import { expectError } from './support.ts'

const der = (...numbers: string[]): Buffer => {
  const integers = numbers.map((hex) =>
    Buffer.concat([Buffer.from([2, hex.length / 2]), Buffer.from(hex, 'hex')]),
  )
  const content = Buffer.concat(integers)
  return Buffer.concat([Buffer.from([0x30, content.length]), content])
}

test('the two numbers of an ECDSA signature always have the same size', () => {
  const full = '7f'.repeat(32)
  const pad = (hex: string): string => hex.padStart(64, '0')
  expect(toJwsSignature('ES256', der(full, full)).toString('hex')).toBe(full + full)
  // A number that starts with a 1 has a zero before, and a small one has fewer bytes.
  const high = `ff${'00'.repeat(31)}`
  expect(toJwsSignature('ES256', der(`00${high}`, '05')).toString('hex')).toBe(high + pad('05'))
  expect(toJwsSignature('ES256', der('0102', `00${high}`)).toString('hex')).toBe(pad('0102') + high)
})

test('what is already as a JWS asks does not change', () => {
  const signature = Buffer.alloc(64, 1)
  expect(toJwsSignature('ES256', signature)).toBe(signature)
  expect(toJwsSignature('RS256', signature)).toBe(signature)
})

test('it says when it does not understand a signature', async () => {
  const convert = async (content: Buffer): Promise<Buffer> => toJwsSignature('ES256', content)
  await expectError(convert(Buffer.from('error')), 'signature-not-understood')
  await expectError(convert(Buffer.from('30030c0161', 'hex')), 'signature-not-understood')
})

test.for([
  ['P-256', 'ES256', 64],
  ['P-384', 'ES384', 96],
  ['P-521', 'ES512', 132],
] as const)('the curve %s signs with %s', ([namedCurve, algorithm, size]) => {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve })
  expect(sealAlgorithmFor(privateKey)).toBe(algorithm)
  expect(signWith(algorithm, privateKey, Buffer.from('text'))).toHaveLength(size)
  const hash = { ES256: 'sha256', ES384: 'sha384', ES512: 'sha512' }[algorithm]
  for (let count = 0; count < 20; count++)
    expect(toJwsSignature(algorithm, sign(hash, Buffer.from('text'), privateKey))).toHaveLength(size)
})

test('the keys that the wallet does not accept are not used', async () => {
  const { privateKey } = generateKeyPairSync('ed25519')
  await expectError((async () => sealAlgorithmFor(privateKey))(), 'key-kind-not-supported')
})

test('the algorithm that a seal says has to be the one of its key', async () => {
  const { ecdsaSeal } = await createTestPki('http://127.0.0.1')
  const data = Buffer.from('text')
  const signature = sign('sha384', data, { key: ecdsaSeal.key, dsaEncoding: 'ieee-p1363' })
  // The signature is right, but ES384 is with the curve P-384, and this key is of P-256.
  expect(verifyJws('ES384', ecdsaSeal.certificate, data, signature)).toBe(false)
  const right = signWith('ES256', ecdsaSeal.key, data)
  expect(verifyJws('ES256', ecdsaSeal.certificate, data, right)).toBe(true)
})
