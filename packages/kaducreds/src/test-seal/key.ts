import { type SealKey, softwareKey } from '../keys/key.ts'
import { loadTestPki } from './pki.ts'
import { startTestServices } from './services.ts'

/** The seal that `kaducreds test-seal` creates. */
export interface TestKeyConfig {
  type: 'test'
  directory: string
}

/** Open the test seal, and start in this machine the services that a real one has in the network. */
export async function openTestKey({ directory }: TestKeyConfig): Promise<SealKey> {
  const pki = await loadTestPki(directory)
  const services = await startTestServices(Number(new URL(pki.base).port))
  services.use(pki)
  try {
    const key = await softwareKey(directory, pki.seal.key, [pki.seal.certificate, pki.root.certificate])
    return { ...key, close: services.close }
  } catch (error) {
    await services.close()
    throw error
  }
}
