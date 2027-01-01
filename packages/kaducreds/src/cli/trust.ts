import { homedir } from 'node:os'
import { join } from 'node:path'
import { readCertificates } from '../certificates.ts'
import type { Config } from '../config.ts'
import { europeanLists } from '../trust/european-lists.ts'
import type { VerifyOptions } from '../verify.ts'

const cacheDirectory = (): string =>
  join(process.env['XDG_CACHE_HOME'] || join(homedir(), '.cache'), 'kaducreds')

/** In whom the configuration trusts. */
export async function trustOf(config: Config | undefined): Promise<VerifyOptions> {
  const { roots = [], europeanLists: withLists = true } = config?.trust ?? {}
  return {
    roots: await readCertificates(roots),
    lists: withLists && europeanLists({ cacheDirectory: cacheDirectory() }),
  }
}
