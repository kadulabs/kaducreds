import { type KeyObject, createPublicKey } from 'node:crypto'
import { type SealAlgorithm, sealAlgorithmFor, signWith } from '../algorithms.ts'
import { type Certificate, completeChain, publicKeyOf } from '../certificates.ts'
import { KaducredsError } from '../errors.ts'

/** The key of a seal, wherever it is. Who seals does not know if it is in a file, in a device or in another company. */
export interface SealKey {
  /** Where it is, for people. */
  readonly description: string
  readonly algorithm: SealAlgorithm
  /** The certificate of the seal, and then the ones of its authorities, up to the root if they are known. */
  readonly chain: readonly [Certificate, ...Certificate[]]
  /** Sign as a JWS asks: with ECDSA, two numbers one after the other, and not a DER structure. */
  sign(data: Uint8Array): Promise<Buffer>
  /** Free the device, if there is one. */
  close(): Promise<void>
}

/** The passwords are never in the configuration, that is copied and sent by email: only the name of their variable. */
export function readSecret(variable: string): string {
  const value = process.env[variable]
  if (!value) throw new KaducredsError('secret-missing', { variable })
  return value
}

/** A key that is in the memory of this program. */
export async function softwareKey(
  description: string,
  key: KeyObject,
  certificates: readonly Certificate[],
): Promise<SealKey> {
  const publicKey = createPublicKey(key).export({ format: 'der', type: 'spki' })
  const certificate = certificates.find((candidate) => publicKeyOf(candidate).equals(publicKey))
  if (!certificate) throw new KaducredsError('key-without-certificate', { key: description })
  const algorithm = sealAlgorithmFor(key)
  return {
    description,
    algorithm,
    chain: await completeChain(certificate, certificates),
    sign: async (data) => signWith(algorithm, key, data),
    close: async () => {},
  }
}
