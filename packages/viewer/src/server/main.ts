import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import {
  KaducredsError,
  europeanLists,
  openInstitution,
  readCertificates,
  readConfig,
  userCacheDirectory,
} from 'kaducreds'
import { createChecker } from './checker.ts'
import { messages } from './messages.ts'
import { readPageFiles } from './page-files.ts'
import { createRemote } from './remote.ts'
import { createViewer } from './server.ts'
import { traceOf } from './trace.ts'

const HOUR = 60 * 60 * 1000
const write = (text: string): void => void process.stdout.write(`${text}\n`)
const warn = (text: string): void => void process.stderr.write(`${text}\n`)

const { values } = parseArgs({
  options: { config: { type: 'string' }, host: { type: 'string' }, port: { type: 'string' } },
})
const host = values.host ?? process.env['HOST'] ?? '127.0.0.1'
const port = Number(values.port ?? process.env['PORT'] ?? 8080)
const configFile = values.config ?? process.env['KADUCREDS_CONFIG']

try {
  const config = configFile === undefined ? {} : await readConfig(configFile)
  const { roots = [], europeanLists: withLists = true } = config.trust ?? {}
  const institution = config.institution && (await openInstitution(config.institution))
  const files = await readPageFiles(fileURLToPath(new URL('../../dist/', import.meta.url)))
  // Each thread reads them. If they are wrong, better to know it now.
  await readCertificates(roots)
  const cacheDirectory = userCacheDirectory()
  const checker = createChecker({
    worker: { roots, europeanLists: withLists, cacheDirectory },
    onFailure: (error) => warn(messages.threadFailed(traceOf(error))),
  })
  const server = createViewer({
    checker,
    remote: createRemote(config.viewer?.sources ?? []),
    files,
    institution,
  })
  server.listen(port, host)
  await once(server, 'listening')
  write(messages.ready(`http://${host}:${(server.address() as AddressInfo).port}/`, configFile))
  if (withLists) keepLists(cacheDirectory, institution?.country ?? 'ES')

  for (const signal of ['SIGINT', 'SIGTERM'] as const)
    process.once(signal, () => {
      server.close()
      void checker.close().then(() => process.exit(0))
    })
} catch (error) {
  const isKnown = error instanceof KaducredsError
  const { code } = error as NodeJS.ErrnoException
  if (!isKnown && code !== 'ENOENT' && code !== 'EADDRINUSE') throw error
  warn(isKnown ? error.message : code === 'ENOENT' ? messages.notBuilt() : messages.portTaken(port))
  process.exitCode = 1
}

/** The list of a country takes half a minute. It is here before somebody needs it, and it is never the one of yesterday. */
function keepLists(cacheDirectory: string, country: string): void {
  const refresh = (): void => {
    europeanLists({ cacheDirectory, maxAge: HOUR })
      .country(country)
      .catch((error: unknown) => warn(messages.listsFailed((error as Error).message)))
  }
  refresh()
  setInterval(refresh, 6 * HOUR).unref()
}
