import { access, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, parse } from 'node:path'
import { parseArgs } from 'node:util'
import { readCertificates } from '../certificates.ts'
import { type Config, readConfig } from '../config.ts'
import { readCredential } from '../elm/credential.ts'
import { validateCredential } from '../elm/validate.ts'
import { KaducredsError } from '../errors.ts'
import { openKey } from '../keys/index.ts'
import { type Level, levels } from '../seal/jades.ts'
import { signCredential } from '../sign.ts'
import { createTestSeal } from '../test-seal/index.ts'
import { EXAMPLE_ORGANIZATION } from '../test-seal/pki.ts'
import { europeanLists } from '../trust/european-lists.ts'
import { verifyCredential } from '../verify.ts'
import {
  describeSealing,
  describeTestSeal,
  describeValidation,
  describeVerification,
  fileReasons,
  help,
  messages,
} from './texts.ts'

/** `undetermined` is not a no: a service has not answered, for example, and later it can be different. */
export const EXIT = { ok: 0, notValid: 1, failed: 2, undetermined: 3 } as const
export type ExitCode = (typeof EXIT)[keyof typeof EXIT]

export interface Output {
  /** The result, that another program can read. */
  out(text: string): void
  /** What goes wrong. */
  error(text: string): void
}

/** Something that who writes the command has to correct. */
class CommandError extends Error {
  readonly showHelp: boolean
  constructor(message: string, { showHelp = true }: { showHelp?: boolean } = {}) {
    super(message)
    this.showHelp = showHelp
  }
}

const DEFAULT_CONFIG = 'kaducreds.json'
const DEFAULT_TEST_SEAL = 'test-seal'

const OPTIONS = {
  config: { type: 'string' },
  json: { type: 'boolean' },
  offline: { type: 'boolean' },
  output: { type: 'string' },
  level: { type: 'string' },
  'skip-checks': { type: 'boolean' },
  organization: { type: 'string' },
  'organization-id': { type: 'string' },
} as const
type Option = keyof typeof OPTIONS
type Values = ReturnType<typeof parseArgs<{ options: typeof OPTIONS }>>['values']

interface Command {
  options: readonly Option[]
  run(positionals: readonly string[], values: Values, output: Output): Promise<ExitCode>
}

const COMMANDS: ReadonlyMap<string, Command> = new Map([
  ['validate', { options: ['json'], run: validate }],
  ['sign', { options: ['config', 'output', 'level', 'skip-checks'], run: sign }],
  ['verify', { options: ['config', 'json', 'offline'], run: verify }],
  ['test-seal', { options: ['organization', 'organization-id'], run: testSeal }],
])

/** Run a command. What the user can solve is said in `output`, and it is never thrown. */
export async function run(args: readonly string[], output: Output): Promise<ExitCode> {
  const [name, ...rest] = args
  if (name === undefined || args.includes('--help')) {
    output.out(help)
    return name === undefined ? EXIT.failed : EXIT.ok
  }
  if (name === '--version') {
    output.out(await version())
    return EXIT.ok
  }
  try {
    const command = COMMANDS.get(name)
    if (!command) throw new CommandError(messages.commandUnknown(name))
    const { values, positionals } = readArguments(rest)
    const wrong = (Object.keys(values) as Option[]).find((option) => !command.options.includes(option))
    if (wrong) throw new CommandError(messages.optionNotOf(wrong, name))
    return await command.run(positionals, values, output)
  } catch (error) {
    if (error instanceof CommandError)
      output.error(error.showHelp ? `${error.message}\n${messages.seeHelp()}` : error.message)
    else if (error instanceof KaducredsError) output.error(error.message)
    else throw error
    return EXIT.failed
  }
}

// ---- the commands ---------------------------------------------------------------------------------------------------

async function validate(files: readonly string[], { json }: Values, { out }: Output): Promise<ExitCode> {
  const { credential } = readCredential(await read(onlyOne(files)))
  const validation = await validateCredential(credential)
  out(json ? toJson(validation) : describeValidation(validation.problems))
  return validation.valid ? EXIT.ok : EXIT.notValid
}

async function sign(files: readonly string[], values: Values, { out, error }: Output): Promise<ExitCode> {
  if (files.length === 0) throw new CommandError(messages.fileMissing())
  if (files.length > 1 && values.output) throw new CommandError(messages.outputForOne())
  const config = await findConfig(values)
  if (!config?.seal) {
    const missing = config ? messages.sealMissing : messages.configMissing
    throw new CommandError(missing(values.config ?? DEFAULT_CONFIG), { showHelp: false })
  }
  const level = levelOf(values.level ?? config.seal.level)
  const key = await openKey(config.seal.key)
  let sealed = 0
  try {
    // One after the other: the free services of timestamps do not admit many at the same time. If one fails, the others
    // are not to blame.
    for (const input of files) {
      try {
        const result = values.output ?? sealedName(input)
        const content = await read(input)
        await assertFree(result)
        const document = await signCredential(content, {
          key,
          level,
          timestampUrl: config.seal.timestampUrl,
          skipChecks: values['skip-checks'],
        })
        // `wx`: a sealed credential is never lost under another one, not even if it appears meanwhile.
        await writeFile(result, `${JSON.stringify(document, null, 2)}\n`, { flag: 'wx' })
        out(describeSealing.sealed(input, result))
        sealed++
      } catch (reason) {
        if (!(reason instanceof KaducredsError || reason instanceof CommandError)) throw reason
        error(describeSealing.failed(input, reason.message))
      }
    }
  } finally {
    await key.close()
  }
  if (files.length > 1) out(describeSealing.summary(sealed, files.length))
  return sealed === files.length ? EXIT.ok : EXIT.failed
}

async function verify(files: readonly string[], values: Values, { out }: Output): Promise<ExitCode> {
  const content = await read(onlyOne(files))
  const trust = (await findConfig(values))?.trust
  const verification = await verifyCredential(content, {
    roots: await readCertificates(trust?.roots ?? []),
    lists: trust?.europeanLists === false ? false : europeanLists({ cacheDirectory: cacheDirectory() }),
    offline: values.offline ?? false,
  })
  const { result, checks } = verification
  out(values.json ? toJson({ result, checks }) : describeVerification(verification))
  return { verified: EXIT.ok, rejected: EXIT.notValid, undetermined: EXIT.undetermined }[result]
}

async function testSeal(directories: readonly string[], values: Values, { out }: Output): Promise<ExitCode> {
  const { organization: name, 'organization-id': id } = values
  if (Boolean(name) !== Boolean(id)) throw new CommandError(messages.organizationIncomplete())
  const organization = name && id ? { name, id } : EXAMPLE_ORGANIZATION
  const directory = directories.length === 0 ? DEFAULT_TEST_SEAL : onlyOne(directories)
  out(describeTestSeal(await createTestSeal(directory, { organization }), organization.name))
  return EXIT.ok
}

// ---- what they share ------------------------------------------------------------------------------------------------

function readArguments(args: string[]): { values: Values; positionals: string[] } {
  try {
    return parseArgs({ args, options: OPTIONS, allowPositionals: true })
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException
    const option = /'(--?[^\s'=]+)/.exec(message)?.[1]
    if (!code?.startsWith('ERR_PARSE_ARGS') || !option) throw error
    const describe =
      code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION' ? messages.optionUnknown : messages.optionValueWrong
    throw new CommandError(describe(option))
  }
}

function onlyOne(files: readonly string[]): string {
  const [file, other] = files
  if (file === undefined) throw new CommandError(messages.fileMissing())
  if (other !== undefined) throw new CommandError(messages.tooMany(other))
  return file
}

function levelOf(level: string | undefined): Level | undefined {
  if (level !== undefined && !levels.includes(level as Level))
    throw new KaducredsError('level-unknown', { level, levels })
  return level as Level | undefined
}

async function read(file: string): Promise<Buffer> {
  try {
    return await readFile(file)
  } catch (error) {
    const { code = '', message } = error as NodeJS.ErrnoException
    throw new CommandError(messages.fileNotReadable(file, fileReasons[code] ?? message), { showHelp: false })
  }
}

const exists = (file: string): Promise<boolean> =>
  access(file).then(
    () => true,
    () => false,
  )

/** Before sealing, and not only after: a seal has a cost, and in some services also a price. */
async function assertFree(file: string): Promise<void> {
  if (await exists(file)) throw new CommandError(messages.fileExists(file), { showHelp: false })
}

/** The one that is said has to exist. The default one, only if it is needed. */
async function findConfig({ config }: Values): Promise<Config | undefined> {
  if (config === undefined && !(await exists(DEFAULT_CONFIG))) return undefined
  return readConfig(config ?? DEFAULT_CONFIG)
}

/** `diploma.jsonld` → `diploma.sealed.jsonld` */
function sealedName(file: string): string {
  const { dir, name, ext } = parse(file)
  return join(dir, `${name}.sealed${ext || '.jsonld'}`)
}

const cacheDirectory = (): string =>
  join(process.env['XDG_CACHE_HOME'] || join(homedir(), '.cache'), 'kaducreds')

const toJson = (value: unknown): string => JSON.stringify(value, null, 2)

async function version(): Promise<string> {
  const content = await readFile(new URL('../../package.json', import.meta.url), 'utf8')
  return (JSON.parse(content) as { version: string }).version
}
