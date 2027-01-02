import { userCacheDirectory } from '../cache.ts'
import { hasCode } from '../errors.ts'
import { type Esco, type EscoConfig, openEsco } from '../esco.ts'
import { describeEsco } from './texts.ts'

/**
 * Read something that can speak of ESCO, and compare it. ESCO is only opened if it is needed: the first time, it has to be
 * downloaded. With `checked: false`, it has been needed, and it could not be.
 */
export async function readWithEsco<Value>(
  read: (esco: Esco | undefined) => Value,
  { check = true, version }: EscoConfig = {},
  warn: (text: string) => void,
): Promise<{ value: Value; checked: boolean }> {
  if (!check || !isEscoUsed(read)) return { value: read(undefined), checked: true }
  let esco: Esco | undefined
  try {
    esco = await openEsco({
      version,
      cacheDirectory: userCacheDirectory(),
      onDownload: (name) => warn(describeEsco.downloading(name)),
    })
  } catch (error) {
    if (!hasCode(error, 'esco-unavailable')) throw error
    warn(describeEsco.unavailable(error.message))
  }
  return { value: read(esco), checked: esco !== undefined }
}

/** Who reads it is the only one who knows if there is something of ESCO. */
function isEscoUsed(read: (esco: Esco) => unknown): boolean {
  let used = false
  const nobody: Esco = {
    version: '',
    namesOf: () => {
      used = true
      return undefined
    },
  }
  try {
    read(nobody)
  } catch {
    // What is wrong is said afterwards.
  }
  return used
}
