import { type KeyObject, createPrivateKey } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { readCertificates } from '../certificates.ts'
import { KaducredsError, reasonOf } from '../errors.ts'
import { type SealKey, softwareKey } from './key.ts'

/** A key without a password, in a text file. Only to try it: whoever copies the file can seal. */
export interface PemKeyConfig {
  type: 'pem'
  /** The private key (PKCS#8). */
  key: string
  /** Its certificate and, if there are any, the ones of its authorities. */
  certificate: string
}

export async function openPemKey({ key, certificate }: PemKeyConfig): Promise<SealKey> {
  let privateKey: KeyObject
  try {
    privateKey = createPrivateKey(await readFile(key, 'utf8'))
  } catch (error) {
    throw new KaducredsError('key-file-not-readable', { file: key, reason: reasonOf(error) })
  }
  return softwareKey(key, privateKey, await readCertificates([certificate]))
}
