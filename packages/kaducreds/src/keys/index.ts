import { KaducredsError } from '../errors.ts'
import { type TestKeyConfig, openTestKey } from '../test-seal/key.ts'
import { type CscKeyConfig, openCscKey } from './csc.ts'
import type { SealKey } from './key.ts'
import { type P12KeyConfig, openP12Key } from './p12.ts'
import { type PemKeyConfig, openPemKey } from './pem.ts'
import { type Pkcs11KeyConfig, openPkcs11Key } from './pkcs11.ts'

export type KeyConfig = PemKeyConfig | P12KeyConfig | Pkcs11KeyConfig | CscKeyConfig | TestKeyConfig
export const keyTypes: readonly KeyConfig['type'][] = ['p12', 'pkcs11', 'csc', 'pem', 'test']

/** Open the key of the seal. Whoever opens it has to close it. */
export async function openKey(config: KeyConfig): Promise<SealKey> {
  switch (config.type) {
    case 'pem':
      return openPemKey(config)
    case 'p12':
      return openP12Key(config)
    case 'pkcs11':
      return openPkcs11Key(config)
    case 'csc':
      return openCscKey(config)
    case 'test':
      return openTestKey(config)
    default:
      throw new KaducredsError('key-type-unknown', {
        type: (config as { type?: unknown }).type,
        types: keyTypes,
      })
  }
}
