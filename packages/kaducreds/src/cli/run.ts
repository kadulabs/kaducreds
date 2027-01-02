import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { readCredential } from '../elm/credential.ts'
import { validateCredential } from '../elm/validate.ts'
import { KaducredsError } from '../errors.ts'
import { prepareCredential } from '../prepare.ts'
import { createTestSeal } from '../test-seal/index.ts'
import { EXAMPLE_ORGANIZATION } from '../test-seal/pki.ts'
import { verifyCredential } from '../verify.ts'
import { deposit } from './deposit.ts'
import { CommandError, findConfig, read } from './files.ts'
import { importProgramme } from './import.ts'
import { preview } from './preview.ts'
import { check, issue } from './programme.ts'
import { revoke } from './revoke.ts'
import { prepare, sign } from './sign.ts'
import {
  describeTestSeal,
  describeValidation,
  describeVerification,
  help,
  messages,
  toJson,
} from './texts.ts'
import { trustOf } from './trust.ts'

/** `undetermined` is not a no: a service has not answered, for example, and later it can be different. */
export const EXIT = { ok: 0, notValid: 1, failed: 2, undetermined: 3 } as const
export type ExitCode = (typeof EXIT)[keyof typeof EXIT]

export interface Output {
  /** The result, that another program can read. */
  out(text: string): void
  /** What goes wrong. */
  error(text: string): void
}

/** How a command ends, and the last thing that it says. */
export interface Outcome {
  state: keyof typeof EXIT
  text: string
}

const DEFAULT_TEST_SEAL = 'test-seal'

const OPTIONS = {
  config: { type: 'string' },
  'dry-run': { type: 'boolean' },
  json: { type: 'boolean' },
  cover: { type: 'string' },
  offline: { type: 'boolean' },
  output: { type: 'string' },
  level: { type: 'string' },
  'skip-checks': { type: 'boolean' },
  organization: { type: 'string' },
  'organization-id': { type: 'string' },
  to: { type: 'string' },
} as const
type Option = keyof typeof OPTIONS
type Values = ReturnType<typeof parseArgs<{ options: typeof OPTIONS }>>['values']

interface Command {
  options: readonly Option[]
  run(positionals: readonly string[], values: Values, output: Output): Promise<ExitCode>
}

const COMMANDS: ReadonlyMap<string, Command> = new Map<string, Command>([
  ['import', { options: ['config', 'output'], run: ending(importProgramme) }],
  ['check', { options: ['config', 'json'], run: ending(check) }],
  ['preview', { options: ['config', 'cover', 'output'], run: ending(preview) }],
  ['issue', { options: ['config', 'output'], run: ending(issue) }],
  ['validate', { options: ['json'], run: validate }],
  [
    'prepare',
    {
      options: ['config', 'output'],
      run: async (files, values, output) => ((await prepare(files, values, output)) ? EXIT.ok : EXIT.failed),
    },
  ],
  [
    'sign',
    {
      options: ['config', 'output', 'level', 'skip-checks'],
      run: async (files, values, output) => ((await sign(files, values, output)) ? EXIT.ok : EXIT.failed),
    },
  ],
  ['verify', { options: ['config', 'json', 'offline'], run: verify }],
  [
    'deposit',
    {
      options: ['config', 'to', 'dry-run'],
      run: async (files, values, output) => ((await deposit(files, values, output)) ? EXIT.ok : EXIT.failed),
    },
  ],
  ['revoke', { options: ['config', 'output', 'level'], run: ending(revoke) }],
  ['test-seal', { options: ['organization', 'organization-id'], run: testSeal }],
])

/** A command that says how it has ended. */
function ending(
  command: (files: readonly string[], values: Values, output: Output) => Promise<Outcome>,
): Command['run'] {
  return async (files, values, output) => {
    const { state, text } = await command(files, values, output)
    output.out(text)
    return EXIT[state]
  }
}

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
  const { credential, sealed } = readCredential(await read(onlyOne(files)))
  const validation = await validateCredential(credential)
  if (json) out(toJson(validation))
  else if (validation.valid || sealed) out(describeValidation(validation.problems))
  else {
    // What is put before sealing does not have to be corrected by anybody, and without it some problems cannot be understood.
    const prepared = await prepareCredential(credential)
    const { problems } = await validateCredential(prepared.credential)
    out(describeValidation(problems, prepared.added))
  }
  return validation.valid ? EXIT.ok : EXIT.notValid
}

async function verify(files: readonly string[], values: Values, { out }: Output): Promise<ExitCode> {
  const content = await read(onlyOne(files))
  const verification = await verifyCredential(content, {
    ...(await trustOf(await findConfig(values.config))),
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

async function version(): Promise<string> {
  const content = await readFile(new URL('../../package.json', import.meta.url), 'utf8')
  return (JSON.parse(content) as { version: string }).version
}
