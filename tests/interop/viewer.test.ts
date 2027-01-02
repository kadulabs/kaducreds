import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { example, startAuthority } from '../../packages/kaducreds/test/support.ts'
import { run } from './docker.ts'

// The image of the viewer, as a university would put it in its server.

const IMAGE = 'kaducreds-test-viewer'
const repository = fileURLToPath(new URL('../../', import.meta.url))
const authority = await startAuthority()
let directory: string
let container: string
let base: string

beforeAll(async () => {
  const file = 'packages/viewer/Dockerfile'
  await run('docker', ['build', '--quiet', '--file', file, '--tag', IMAGE, '.'], { cwd: repository })
  directory = await mkdtemp(join(tmpdir(), 'kaducreds-viewer-'))
  const config = join(directory, 'config')
  // It is another user who reads it inside.
  await mkdir(config, { mode: 0o755 })
  await writeFile(join(config, 'root.pem'), authority.pki.root.certificate.toString('pem'))
  await writeFile(
    join(config, 'kaducreds.json'),
    JSON.stringify({ trust: { roots: ['root.pem'], europeanLists: false } }),
  )
  await run('chmod', ['755', directory])
  const { stdout } = await run('docker', [
    'run',
    '--detach',
    '--rm',
    '--publish',
    '127.0.0.1::8080',
    '--read-only',
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges',
    '--volume',
    `${config}:/config:ro`,
    '--env',
    'KADUCREDS_CONFIG=/config/kaducreds.json',
    IMAGE,
  ])
  container = stdout.trim()
  const { stdout: address } = await run('docker', ['port', container, '8080/tcp'])
  base = `http://${address.trim().split('\n')[0]}`
  await vi.waitFor(() => fetch(`${base}/healthz`), { timeout: 60_000, interval: 250 })
})
afterAll(async () => {
  if (container) await run('docker', ['stop', '--time', '5', container])
  await rm(directory, { recursive: true, force: true })
})

const check = async (credential: object): Promise<{ result: string }> => {
  const response = await fetch(`${base}/api/checks`, { method: 'POST', body: JSON.stringify(credential) })
  expect(response.status).toBe(200)
  return (await response.json()) as { result: string }
}

test('checks credentials with the configuration of the university', async () => {
  const sealed = await authority.sign()
  expect((await check(sealed)).result).toBe('verified')
  expect((await check({ ...sealed, payload: sealed.payload.replace('Marcos', 'Marcas') })).result).toBe(
    'rejected',
  )
  expect((await check(example())).result).toBe('rejected')
})

test('has the page and the licences of what it has inside', async () => {
  const page = await (await fetch(base)).text()
  const [, script] = /src="\.\/(assets\/[^"]+\.js)"/.exec(page)!
  expect((await fetch(`${base}/${script}`)).ok).toBe(true)
  const notice = await run('docker', ['exec', container, 'cat', 'NOTICE'])
  expect(notice.stdout).toBe(await readFile(join(repository, 'NOTICE'), 'utf8'))
})

test('does not run as the administrator, and has nothing of the tests', async () => {
  const { stdout } = await run('docker', ['exec', container, 'sh', '-c', 'id -un; ls packages/*'])
  expect(stdout).toMatch(/^node\n/)
  expect(stdout).not.toMatch(/^test$/m)
})
