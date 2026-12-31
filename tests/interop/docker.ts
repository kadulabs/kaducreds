import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

export const run = promisify(execFile)

/** Build the image of a directory next to this file. */
export async function buildImage(name: string, options: readonly string[] = []): Promise<string> {
  const image = `kaducreds-test-${name}`
  const directory = fileURLToPath(new URL(name, import.meta.url))
  await run('docker', ['build', '--quiet', '--tag', image, ...options, directory])
  return image
}

export interface RunOptions {
  /** What it can read, and nothing else. */
  directory: string
  environment?: Record<string, string>
  /** Instead of the one of the image. */
  entrypoint?: string
}

/** Run it and get what it writes. It shares the network of the machine, to reach the services of the test seal. */
export async function runImage(
  image: string,
  args: readonly string[],
  { directory, environment = {}, entrypoint }: RunOptions,
): Promise<string> {
  const options = ['--rm', '--network', 'host', '--volume', `${directory}:/work:ro`, '--workdir', '/work']
  if (entrypoint) options.push('--entrypoint', entrypoint)
  const variables = Object.entries(environment).flatMap(([name, value]) => ['--env', `${name}=${value}`])
  const { stdout } = await run('docker', ['run', ...options, ...variables, image, ...args], {
    maxBuffer: 64 * 1024 * 1024,
  })
  return stdout
}
