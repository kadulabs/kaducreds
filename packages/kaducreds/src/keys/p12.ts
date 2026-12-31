import { readFile } from 'node:fs/promises'
import { KaducredsError, reasonOf } from '../errors.ts'
import { type SealKey, readSecret, softwareKey } from './key.ts'
import { readPkcs12 } from './pkcs12.ts'

/** A file .p12 or .pfx, with the key, its certificate and a password. */
export interface P12KeyConfig {
  type: 'p12'
  file: string
  /** The variable that has the password. */
  passwordEnv?: string
}

export async function openP12Key({
  file,
  passwordEnv = 'KADUCREDS_PASSWORD',
}: P12KeyConfig): Promise<SealKey> {
  let content: Buffer
  try {
    content = await readFile(file)
  } catch (error) {
    throw new KaducredsError('key-file-not-readable', { file, reason: reasonOf(error) })
  }
  const { key, certificates } = readPkcs12(content, readSecret(passwordEnv))
  return softwareKey(file, key, certificates)
}
