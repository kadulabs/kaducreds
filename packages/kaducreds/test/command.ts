import { execFile } from 'node:child_process'
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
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

/** Another process, in a directory of its own that has the example, as a person runs the commands. */
export async function openTerminal(): Promise<Terminal> {
  const directory = await mkdtemp(join(tmpdir(), 'kaducreds-cli-'))
  const at = (file: string): string => join(directory, file)
  await copyFile(examplePath, at('diploma.jsonld'))
  const env = { ...process.env, XDG_CACHE_HOME: at('cache') }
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
