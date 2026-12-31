import { KeyObject, constants, createHash, createPublicKey, sign, verify } from 'node:crypto'
import { AlgorithmIdentifier } from '@peculiar/asn1-x509'
import * as asn1js from 'asn1js'
import { type Certificate, publicKeyOf } from './certificates.ts'
import { KaducredsError } from './errors.ts'

export type HashName = 'sha256' | 'sha384' | 'sha512'

export const OID = {
  signedData: '1.2.840.113549.1.7.2',
  contentType: '1.2.840.113549.1.9.3',
  messageDigest: '1.2.840.113549.1.9.4',
  signingTime: '1.2.840.113549.1.9.5',
  timestampInfo: '1.2.840.113549.1.9.16.1.4',
  signingCertificateV2: '1.2.840.113549.1.9.16.2.47',
  ocspBasic: '1.3.6.1.5.5.7.48.1.1',
  timeStampingUsage: '1.3.6.1.5.5.7.3.8',
  ocspSigningUsage: '1.3.6.1.5.5.7.3.9',
  sha1: '1.3.14.3.2.26',
  sha256: '2.16.840.1.101.3.4.2.1',
  sha384: '2.16.840.1.101.3.4.2.2',
  sha512: '2.16.840.1.101.3.4.2.3',
  sha256WithRsa: '1.2.840.113549.1.1.11',
  rsaPss: '1.2.840.113549.1.1.10',
} as const

const HASH_OF_OID: Record<string, HashName> = {
  [OID.sha256]: 'sha256',
  [OID.sha384]: 'sha384',
  [OID.sha512]: 'sha512',
}

/** SHA-1 is not here on purpose: a signature with it proves nothing. */
const HASH_OF_SIGNATURE: Record<string, HashName> = {
  '1.2.840.113549.1.1.11': 'sha256',
  '1.2.840.113549.1.1.12': 'sha384',
  '1.2.840.113549.1.1.13': 'sha512',
  '1.2.840.10045.4.3.2': 'sha256',
  '1.2.840.10045.4.3.3': 'sha384',
  '1.2.840.10045.4.3.4': 'sha512',
}
/** The ones that do not say the hash in their identifier: it comes from another place. */
const WITHOUT_HASH = new Set(['1.2.840.113549.1.1.1', '1.2.840.10045.2.1', OID.rsaPss])

export const digest = (hash: HashName | 'sha1', data: Uint8Array): Buffer =>
  createHash(hash).update(data).digest()
export const hashOfOid = (oid: string): HashName | undefined => HASH_OF_OID[oid]

export function algorithmIdentifier(oid: string): AlgorithmIdentifier {
  return new AlgorithmIdentifier({ algorithm: oid, parameters: null })
}

function keyOf(certificate: Certificate): KeyObject {
  return createPublicKey({ key: publicKeyOf(certificate), format: 'der', type: 'spki' })
}

/** Check a signature of a timestamp, an OCSP answer or a CRL, which say their algorithm with an OID. */
export function verifySignature(
  certificate: Certificate,
  algorithm: string,
  data: Uint8Array,
  signature: Uint8Array,
  hash: HashName = 'sha256',
): boolean {
  const usedHash = HASH_OF_SIGNATURE[algorithm] ?? (WITHOUT_HASH.has(algorithm) ? hash : undefined)
  if (!usedHash) return false
  try {
    const key = keyOf(certificate)
    const pss = { key, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: constants.RSA_PSS_SALTLEN_AUTO }
    return verify(usedHash, data, algorithm === OID.rsaPss ? pss : key, signature)
  } catch {
    return false
  }
}

/** How a seal is signed. The first four are the ones that we write; the others are only verified. */
const JWS = {
  RS256: { hash: 'sha256', key: 'rsa' },
  ES256: { hash: 'sha256', key: 'prime256v1', bytes: 32 },
  ES384: { hash: 'sha384', key: 'secp384r1', bytes: 48 },
  ES512: { hash: 'sha512', key: 'secp521r1', bytes: 66 },
  RS384: { hash: 'sha384', key: 'rsa' },
  RS512: { hash: 'sha512', key: 'rsa' },
  PS256: { hash: 'sha256', key: 'rsa', pss: true },
  PS384: { hash: 'sha384', key: 'rsa', pss: true },
  PS512: { hash: 'sha512', key: 'rsa', pss: true },
} as const satisfies Record<string, { hash: HashName; key: string; bytes?: number; pss?: boolean }>

export type VerifiedAlgorithm = keyof typeof JWS
export type SealAlgorithm = 'RS256' | 'ES256' | 'ES384' | 'ES512'

export const isVerifiedAlgorithm = (name: unknown): name is VerifiedAlgorithm =>
  typeof name === 'string' && Object.hasOwn(JWS, name)
export const hashOf = (algorithm: SealAlgorithm): HashName => JWS[algorithm].hash

const kindOf = (key: KeyObject): string =>
  key.asymmetricKeyType === 'ec'
    ? (key.asymmetricKeyDetails?.namedCurve ?? 'ec')
    : (key.asymmetricKeyType ?? '?')

/** The algorithm for a key: RS256 with RSA, as the official issuer, and the one of its curve with ECDSA. */
export function sealAlgorithmFor(key: KeyObject | Certificate): SealAlgorithm {
  const kind = kindOf(key instanceof KeyObject ? key : keyOf(key))
  const found = (['RS256', 'ES256', 'ES384', 'ES512'] as const).find((name) => JWS[name].key === kind)
  if (!found) throw new KaducredsError('key-kind-not-supported', { kind })
  return found
}

export function signWith(algorithm: SealAlgorithm, key: KeyObject, data: Uint8Array): Buffer {
  return sign(JWS[algorithm].hash, data, { key, dsaEncoding: 'ieee-p1363' })
}

export function verifyJws(
  algorithm: VerifiedAlgorithm,
  certificate: Certificate,
  data: Uint8Array,
  signature: Uint8Array,
): boolean {
  const rule: { hash: HashName; key: string; pss?: boolean } = JWS[algorithm]
  try {
    const key = keyOf(certificate)
    // The algorithm is written by who signs: it has to be the one of the key.
    if (kindOf(key) !== rule.key) return false
    const padding = rule.pss
      ? { padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: constants.RSA_PSS_SALTLEN_DIGEST }
      : {}
    return verify(rule.hash, data, { key, dsaEncoding: 'ieee-p1363', ...padding }, signature)
  } catch {
    return false
  }
}

/**
 * A JWS has an ECDSA signature as two numbers of a fixed size, one after the other. Some devices and services give them
 * inside a DER structure.
 */
export function toJwsSignature(algorithm: SealAlgorithm, signature: Buffer): Buffer {
  const rule: { hash: HashName; bytes?: number } = JWS[algorithm]
  if (!rule.bytes || signature.length === 2 * rule.bytes) return signature
  const size = rule.bytes
  const { result } = asn1js.fromBER(new Uint8Array(signature))
  if (!(result instanceof asn1js.Sequence)) throw new KaducredsError('signature-not-understood')
  const numbers = result.valueBlock.value.map((item) => {
    if (!(item instanceof asn1js.Integer)) throw new KaducredsError('signature-not-understood')
    const number = Buffer.from(item.valueBlock.valueHexView)
    const trimmed = number.subarray(Math.max(0, number.length - size))
    return Buffer.concat([Buffer.alloc(size - trimmed.length), trimmed])
  })
  return Buffer.concat(numbers)
}
