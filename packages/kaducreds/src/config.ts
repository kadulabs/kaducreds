import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { readJson } from './data/read-json.ts'
import { KaducredsError, reasonOf } from './errors.ts'
import { ConfigSchema, type InstitutionConfig, reviewInstitution } from './institution.ts'
import { type KeyConfig, keyTypes } from './keys/index.ts'
import { type Level, levels } from './seal/jades.ts'

/** The file `kaducreds.json`. The passwords do not go here: only the name of the variable that has them. */
export interface Config {
  seal?: {
    key: KeyConfig
    level?: Level
    timestampUrl?: string
  }
  institution?: InstitutionConfig
  trust?: {
    /** Files with the certificates in which who verifies trusts, besides the European lists. */
    roots?: string[]
    /** `false` to trust only in `roots`. */
    europeanLists?: boolean
  }
}

const KNOWN: Record<string, readonly string[]> = {
  '': ['institution', 'seal', 'trust'],
  seal: ['key', 'level', 'timestampUrl'],
  trust: ['roots', 'europeanLists'],
}
/** The options that are the path of a file. The relative ones start in the directory of the configuration. */
const PATHS = ['file', 'key', 'certificate', 'directory'] as const

export async function readConfig(file: string): Promise<Config> {
  let text: string
  let config: Config
  try {
    text = await readFile(file, 'utf8')
    config = JSON.parse(text) as Config
  } catch (error) {
    throw new KaducredsError('config-not-readable', { file, reason: reasonOf(error) })
  }
  // A mistake in the name of an option would leave the default value without saying it.
  for (const [section, names] of Object.entries(KNOWN)) {
    const values: object = section === '' ? config : (config[section as 'seal' | 'trust'] ?? {})
    const unknown = Object.keys(values).find((name) => !names.includes(name))
    if (unknown)
      throw new KaducredsError('config-option-unknown', {
        file,
        option: [section, unknown].filter(Boolean).join('.'),
      })
  }
  const { mistakes } = readJson(text, ConfigSchema, reviewInstitution)
  if (mistakes.length > 0) throw new KaducredsError('config-wrong', { file, mistakes })
  const { institution, seal, trust } = config
  if (seal) {
    if (!keyTypes.includes(seal.key?.type))
      throw new KaducredsError('key-type-unknown', { type: seal.key?.type, types: keyTypes })
    if (seal.level && !levels.includes(seal.level))
      throw new KaducredsError('level-unknown', { level: seal.level, levels })
  }
  const absolute = (path: string): string => resolve(dirname(file), path)
  const key: Record<string, unknown> = { ...seal?.key }
  for (const name of PATHS) if (typeof key[name] === 'string') key[name] = absolute(key[name])
  return {
    ...(institution && {
      institution: { ...institution, ...(institution.logo && { logo: absolute(institution.logo) }) },
    }),
    ...(seal && { seal: { ...seal, key: key as unknown as KeyConfig } }),
    ...(trust && { trust: { ...trust, roots: (trust.roots ?? []).map(absolute) } }),
  }
}
