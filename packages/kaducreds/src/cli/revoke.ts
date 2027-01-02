import { writeFile } from 'node:fs/promises'
import { basename, dirname, join, relative } from 'node:path'
import { readCredential } from '../elm/credential.ts'
import { KaducredsError, reasonOf } from '../errors.ts'
import { openInstitution } from '../institution.ts'
import { openKey } from '../keys/index.ts'
import { type Level, levels } from '../seal/jades.ts'
import { type StatusConfig, sealStatusList } from '../status/list.ts'
import { type StatusRegister, openStatusRegister } from '../status/register.ts'
import { CommandError, DEFAULT_CONFIG, exists, findConfig, read } from './files.ts'
import type { Outcome, Output } from './run.ts'
import { describeRevoking, messages } from './texts.ts'

interface Values {
  config?: string | undefined
  level?: string | undefined
  output?: string | undefined
}

/** The register that the configuration says. */
export const registerOf = ({ list, register }: StatusConfig): Promise<StatusRegister> =>
  openStatusRegister(register!, list)

/** What is not solved by looking at the help. */
const stop = (message: string): CommandError => new CommandError(message, { showHelp: false })

/** Write in the list of a university that some credentials are revoked. Without any, it only makes the list. */
export async function revoke(names: readonly string[], values: Values, { out }: Output): Promise<Outcome> {
  const file = values.config ?? DEFAULT_CONFIG
  const config = await findConfig(values.config)
  const level = levelOf(values.level ?? config?.seal?.level)
  if (!config?.status) throw stop(messages.statusMissing(file, config !== undefined))
  if (!config.institution) throw stop(messages.institutionMissing(file, true))
  if (!config.seal) throw stop(messages.sealMissing(file))
  const institution = await openInstitution(config.institution)
  const register = await registerOf(config.status)
  const output = values.output ?? relative('.', join(dirname(config.status.register!), nameOf(register.list)))
  await assertSameList(output, register.list)

  // All of them, before writing anything: who has to revoke ten does not want to find out which ones are done.
  const wanted: { name: string; id: string; before: Date | undefined }[] = []
  for (const name of names) {
    const id = await identifierOf(name, register)
    wanted.push({ name, id, before: register.revokedSince(id) })
  }
  const ids = wanted.map(({ id }) => id)
  const key = await openKey(config.seal.key)
  const sealed = await sealStatusList(register.listWith(ids), {
    institution,
    key,
    level,
    timestampUrl: config.seal.timestampUrl,
  }).finally(() => key.close())

  // First in the register: if the other one fails, the same command makes the same list.
  await register.revoke(ids)
  try {
    await writeFile(output, `${JSON.stringify(sealed, null, 2)}\n`)
  } catch (error) {
    throw stop(messages.listNotWritten(output, reasonOf(error)))
  }
  for (const { name, before } of wanted)
    out(before ? describeRevoking.before(name, before) : describeRevoking.revoked(name))
  const { list, revoked, assigned } = register
  return { state: 'ok', text: describeRevoking.summary({ output, list, revoked, assigned }) }
}

/** A credential is said with its file, or with its identifier if it is no longer there. */
async function identifierOf(name: string, register: StatusRegister): Promise<string> {
  if (register.has(name)) return name
  let id = name
  if (!name.startsWith('urn:')) {
    const content = await read(name)
    try {
      id = String(readCredential(content).credential['id'])
    } catch (error) {
      if (error instanceof KaducredsError) throw notRevoked(name, error)
      throw error
    }
  }
  if (!register.has(id)) throw notRevoked(name, new KaducredsError('status-not-in-register', { id }))
  return id
}

const notRevoked = (name: string, { message }: Error): CommandError =>
  stop(messages.notRevoked(name, message))

/** The name that the file has in its address. */
const nameOf = (list: string): string => basename(new URL(list).pathname) || 'status-list.jsonld'

/** Each time it is written again. But only over the one of before, and not over something else. */
async function assertSameList(file: string, list: string): Promise<void> {
  if (!(await exists(file))) return
  const content = await read(file)
  try {
    if (readCredential(content).credential['id'] === list) return
  } catch (error) {
    if (!(error instanceof KaducredsError)) throw error
  }
  throw stop(messages.fileExists(file))
}

export function levelOf(level: string | undefined): Level | undefined {
  if (level !== undefined && !levels.includes(level as Level))
    throw new KaducredsError('level-unknown', { level, levels })
  return level as Level | undefined
}
