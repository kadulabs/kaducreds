import { chmod, copyFile, cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { examplePath, startAuthority } from '../../packages/kaducreds/test/support.ts'
import { saveTestPki } from '../../packages/kaducreds/src/test-seal/pki.ts'
import { buildImage, run, runImage } from './docker.ts'

// The package, as it is published, sealing with a key that never leaves a security module.

const { pki, services, verify } = await startAuthority()
const packageDirectory = fileURLToPath(new URL('../../packages/kaducreds', import.meta.url))
let directory: string
let image: string

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'kaducreds-hsm-'))
  await saveTestPki(pki, directory)
  await copyFile(examplePath, join(directory, 'credential.jsonld'))
  await cp(new URL('../../examples', import.meta.url), join(directory, 'examples'), { recursive: true })
  // Without ESCO: this test cannot depend on a service of others.
  const example = join(directory, 'examples/kaducreds.json')
  const withoutEsco = { ...JSON.parse(await readFile(example, 'utf8')), esco: { check: false } }
  await writeFile(example, JSON.stringify(withoutEsco))
  for (const name of ['seal', 'seal-ecdsa']) {
    const key = { type: 'pkcs11', library: '/usr/lib/softhsm/libsofthsm2.so', token: name, label: name }
    const config = { seal: { key, timestampUrl: services.timestampUrl } }
    await writeFile(join(directory, `${name}.json`), JSON.stringify(config))
    // Who reads it in the container is somebody else.
    await chmod(join(directory, `${name}.key.pem`), 0o644)
  }

  const packed = join(directory, 'package')
  await mkdir(packed)
  const { stdout } = await run('pnpm', ['pack', '--json', '--pack-destination', packed], {
    cwd: packageDirectory,
  })
  const { filename } = JSON.parse(stdout.slice(stdout.indexOf('{\n'))) as { filename: string }
  await rename(filename, join(packed, 'kaducreds.tgz'))
  const { version } = JSON.parse(
    await readFile(join(packageDirectory, 'node_modules/pkcs11js/package.json'), 'utf8'),
  ) as { version: string }
  const options = ['--build-context', `package=${packed}`, '--build-arg', `PKCS11JS=${version}`]
  image = await buildImage('hsm', options)
})
afterAll(() => rm(directory, { recursive: true }))

const seal = (name: string, pin = '1234', label = name): Promise<string> =>
  runImage(image, [name, label], { directory, environment: { KADUCREDS_PIN: pin } })

test.concurrent.for(['seal', 'seal-ecdsa'])('%s', async (name) => {
  const document = JSON.parse(await seal(name))
  expect(await verify(document)).toMatchObject({
    result: 'verified',
    checks: { seal: { details: { level: 'LTA' } } },
  })
})

test.concurrent('with a wrong PIN, it says so', async () => {
  await expect(seal('seal', '9999')).rejects.toThrow('El dispositivo ha dado un error: el PIN no es correcto')
})

test.concurrent('without the device, it says which one it looks for', async () => {
  await expect(seal('seal', '1234', 'other')).rejects.toThrow('No se encuentra el dispositivo «seal»')
})

test.concurrent('it also draws the diplomas, in a machine without any font', async () => {
  const files = ['examples/programme.json', 'examples/grades.csv', '--config', 'examples/kaducreds.json']
  const entrypoint = '/app/node_modules/.bin/kaducreds'
  const out = await runImage(image, ['issue', ...files, '--output', '/tmp/credentials'], {
    directory,
    entrypoint,
  })
  expect(out).toContain('6 credenciales de 3 estudiantes, con su PDF.')
})
