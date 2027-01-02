import { mkdir, writeFile } from 'node:fs/promises'
import { join, parse } from 'node:path'
import type { Config } from '../config.ts'
import { validateCredential } from '../elm/validate.ts'
import { KaducredsError } from '../errors.ts'
import { openInstitution } from '../institution.ts'
import { openKey } from '../keys/index.ts'
import { type PrepareOptions, prepareCredential } from '../prepare.ts'
import { signCredential } from '../sign.ts'
import { CommandError, DEFAULT_CONFIG, assertFree, findConfig, read } from './files.ts'
import { levelOf, registerOf } from './revoke.ts'
import type { Output } from './run.ts'
import { describePreparing, describeSealing, messages } from './texts.ts'

// The commands for credentials that are already written, with Kadu Creds or with another program.

interface Values {
  config?: string | undefined
  level?: string | undefined
  output?: string | undefined
  'skip-checks'?: boolean | undefined
}

/** What the university puts in the ones that do not have it. */
const ownOf = async ({ institution, status }: Config = {}): Promise<PrepareOptions> => ({
  institution: institution && (await openInstitution(institution)),
  status: status && (await registerOf(status)),
})

/** One after the other. If one fails, the others are not to blame. */
async function each(
  files: readonly string[],
  { error }: Output,
  work: (file: string) => Promise<void>,
): Promise<number> {
  let right = 0
  for (const file of files) {
    try {
      await work(file)
      right++
    } catch (reason) {
      if (!(reason instanceof KaducredsError || reason instanceof CommandError)) throw reason
      error(describeSealing.failed(file, reason.message))
    }
  }
  return right
}

/** Leave some credentials as they are going to be sealed, with their diploma, to look at them before. */
export async function prepare(files: readonly string[], values: Values, output: Output): Promise<boolean> {
  if (files.length === 0) throw new CommandError(messages.fileMissing())
  const directory = values.output ?? 'credentials'
  const config = await findConfig(values.config)
  const own = await ownOf(config)
  const right = await each(files, output, async (input) => {
    const content = await read(input)
    const { name } = parse(input)
    const [result, diploma] = ['jsonld', 'pdf'].map((extension) => join(directory, `${name}.${extension}`))
    await assertFree(result!)
    await assertFree(diploma!)
    const { credential, added, drawPdf } = await prepareCredential(content, own)
    const { valid, problems } = await validateCredential(credential)
    if (!valid) throw new KaducredsError('credential-not-valid', { problems })
    await mkdir(directory, { recursive: true })
    await writeFile(result!, `${JSON.stringify(credential, null, 2)}\n`, { flag: 'wx' })
    if (drawPdf) await writeFile(diploma!, await drawPdf(), { flag: 'wx' })
    output.out(describePreparing.prepared(input, result!, added))
  })
  if (right > 0) output.out(describePreparing.next(directory, config?.status?.list))
  return right === files.length
}

export async function sign(files: readonly string[], values: Values, output: Output): Promise<boolean> {
  if (files.length === 0) throw new CommandError(messages.fileMissing())
  if (files.length > 1 && values.output) throw new CommandError(messages.outputForOne())
  const config = await findConfig(values.config)
  if (!config?.seal) {
    const missing = config ? messages.sealMissing : messages.configMissing
    throw new CommandError(missing(values.config ?? DEFAULT_CONFIG), { showHelp: false })
  }
  const { timestampUrl } = config.seal
  const level = levelOf(values.level ?? config.seal.level)
  const own = await ownOf(config)
  const key = await openKey(config.seal.key)
  // One after the other: the free services of timestamps do not admit many at the same time.
  const sealed = await each(files, output, async (input) => {
    const result = values.output ?? sealedName(input)
    const content = await read(input)
    await assertFree(result)
    const { credential, added } = await prepareCredential(content, own)
    const skipChecks = values['skip-checks']
    const document = await signCredential(credential, { key, level, timestampUrl, skipChecks })
    // `wx`: a sealed credential is never lost under another one, not even if it appears meanwhile.
    await writeFile(result, `${JSON.stringify(document, null, 2)}\n`, { flag: 'wx' })
    output.out(describePreparing.prepared(input, result, added))
  }).finally(() => key.close())
  if (files.length > 1) output.out(describeSealing.summary(sealed, files.length))
  return sealed === files.length
}

/** `diploma.jsonld` → `diploma.sealed.jsonld` */
function sealedName(file: string): string {
  const { dir, name, ext } = parse(file)
  return join(dir, `${name}.sealed${ext || '.jsonld'}`)
}
