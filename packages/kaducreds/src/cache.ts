import { mkdir, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** Where each person has what is downloaded, and can be downloaded again. */
export const userCacheDirectory = (): string =>
  join(process.env['XDG_CACHE_HOME'] || join(homedir(), '.cache'), 'kaducreds')

/** Keep a copy of something that has been downloaded. Two programs can do it at the same time, and none of them can read half a file. */
export async function saveCopy(directory: string, name: string, text: string): Promise<void> {
  const file = join(directory, name)
  const temporary = `${file}.${process.pid}`
  await mkdir(directory, { recursive: true })
  await writeFile(temporary, text)
  await rename(temporary, file)
}

/** Without HTTPS, anybody in the way could change it. In this same machine there is nobody in the way. */
export const isSafe = (address: string): boolean => /^(https:|http:\/\/127\.0\.0\.1[:/])/.test(address)
