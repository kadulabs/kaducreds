import { execFile } from 'node:child_process'
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { saveEscoCopy } from './esco-support.ts'
import { examplePath } from './support.ts'

const main = fileURLToPath(new URL('../src/cli/main.ts', import.meta.url))

export interface Result {
  code: number
  out: string
  error: string
}

export interface Terminal {
  run(...args: string[]): Promise<Result>
  at(file: string): string
  readJson(file: string): Promise<ReturnType<typeof JSON.parse>>
  close(): Promise<void>
}

/** Nobody listens in that port: a test that needs internet fails. */
const withoutInternet = { NODE_USE_ENV_PROXY: '1', HTTPS_PROXY: 'http://127.0.0.1:1' }

/**
 * Another process, in a directory of its own that has the example, as a person runs the commands. In a computer that has already
 * downloaded ESCO, if nothing else is said.
 */
export async function openTerminal({ withEsco = true } = {}): Promise<Terminal> {
  const directory = await mkdtemp(join(tmpdir(), 'kaducreds-cli-'))
  const at = (file: string): string => join(directory, file)
  await copyFile(examplePath, at('diploma.jsonld'))
  if (withEsco) await saveEscoCopy(at('cache/kaducreds'))
  const env = { ...process.env, ...withoutInternet, XDG_CACHE_HOME: at('cache') }
  return {
    at,
    run: async (...args) => {
      const running = promisify(execFile)(process.execPath, [main, ...args], { cwd: directory, env })
      return running.then(
        ({ stdout, stderr }) => ({ code: 0, out: stdout, error: stderr }),
        ({ code, stdout, stderr }) => ({ code, out: stdout, error: stderr }),
      )
    },
    readJson: async (file) => JSON.parse(await readFile(at(file), 'utf8')),
    close: () => rm(directory, { recursive: true }),
  }
}
