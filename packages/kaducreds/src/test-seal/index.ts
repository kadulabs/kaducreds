import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Config } from '../config.ts'
import { EXAMPLE_ORGANIZATION, type TestOrganization, createTestPki, saveTestPki } from './pki.ts'

export interface TestSealOptions {
  /** In whose name it seals. */
  organization?: TestOrganization | undefined
  /** Where its services will be, in this machine, while something is sealed. */
  port?: number | undefined
}

/** Out of the range that the system gives to the programs that do not choose one. */
const DEFAULT_PORT = 18_977

/** Create a seal without any value, to try all the rest, and the configuration that uses it. It returns its path. */
export async function createTestSeal(directory: string, options: TestSealOptions = {}): Promise<string> {
  const { organization = EXAMPLE_ORGANIZATION, port = DEFAULT_PORT } = options
  const base = `http://127.0.0.1:${port}`
  await saveTestPki(await createTestPki(base, organization), directory)
  const config: Config = {
    seal: { key: { type: 'test', directory: '.' }, level: 'LTA', timestampUrl: `${base}/timestamps` },
    trust: { roots: ['root.pem'], europeanLists: false },
  }
  const file = join(directory, 'kaducreds.json')
  await writeFile(file, `${JSON.stringify(config, null, 2)}\n`)
  return file
}
