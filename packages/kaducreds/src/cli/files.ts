import { access, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { type Config, readConfig } from '../config.ts'
import { fileReasons, messages } from './texts.ts'

/** Something that who writes the command has to correct. */
export class CommandError extends Error {
  readonly showHelp: boolean
  constructor(message: string, { showHelp = true }: { showHelp?: boolean } = {}) {
    super(message)
    this.showHelp = showHelp
  }
}

export async function read(file: string): Promise<Buffer> {
  try {
    return await readFile(file)
  } catch (error) {
    const { code = '', message } = error as NodeJS.ErrnoException
    throw new CommandError(messages.fileNotReadable(file, fileReasons[code] ?? message), { showHelp: false })
  }
}

export const exists = (file: string): Promise<boolean> =>
  access(file).then(
    () => true,
    () => false,
  )

/** Before the work, and not only after: a seal has a cost, and in some services also a price. */
export async function assertFree(file: string): Promise<void> {
  if (await exists(file)) throw new CommandError(messages.fileExists(file), { showHelp: false })
}

export const DEFAULT_CONFIG = 'kaducreds.json'

/** The one that is said has to exist. The default one, only if it is needed. */
export async function findConfig(file: string | undefined): Promise<Config | undefined> {
  if (file === undefined && !(await exists(DEFAULT_CONFIG))) return undefined
  return readConfig(file ?? DEFAULT_CONFIG)
}

/** What is downloaded, and can be downloaded again. */
export const cacheDirectory = (): string =>
  join(process.env['XDG_CACHE_HOME'] || join(homedir(), '.cache'), 'kaducreds')
