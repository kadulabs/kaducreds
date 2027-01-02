import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { type Static, Type } from 'typebox'
import { object } from './data/fields.ts'
import { readJson } from './data/read-json.ts'
import { KaducredsError, reasonOf } from './errors.ts'
import { type EscoConfig, EscoSchema } from './esco.ts'
import { type InstitutionConfig, InstitutionSchema, reviewInstitution } from './institution.ts'
import { type KeyConfig, keyTypes } from './keys/index.ts'
import { type Level, levels } from './seal/jades.ts'
import { type StatusConfig, StatusSchema } from './status/list.ts'
import { type WalletConfig, WalletSchema } from './wallet.ts'
import { type WordConfig, WordSchema, reviewWord } from './word/config.ts'

/** What the web page needs, besides the image of the university. */
const ViewerSchema = object('viewer', {
  // Without encryption, only in this machine. With the last `/`, a folder is not also the ones that start the same.
  sources: Type.Optional(
    Type.Array(
      Type.String({
        pattern: String.raw`^(https://[^\s/?#@]+|http://(localhost|127\.0\.0\.1)(:\d+)?)/([^\s?#]*/)?$`,
      }),
    ),
  ),
})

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
  /** So that the credentials say where to ask if they are revoked. */
  status?: StatusConfig
  wallet?: WalletConfig
  esco?: EscoConfig
  viewer?: Static<typeof ViewerSchema>
  word?: WordConfig
}

/** The sections that are written by who issues the credentials, and that say each mistake with its line. */
const ConfigSchema = Type.Object({
  esco: Type.Optional(EscoSchema),
  institution: Type.Optional(InstitutionSchema),
  status: Type.Optional(StatusSchema),
  viewer: Type.Optional(ViewerSchema),
  wallet: Type.Optional(WalletSchema),
  word: Type.Optional(WordSchema),
})

const KNOWN: Record<string, readonly string[]> = {
  '': ['esco', 'institution', 'seal', 'status', 'trust', 'viewer', 'wallet', 'word'],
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
  const { mistakes } = readJson(text, ConfigSchema, (value, source) => [
    ...reviewInstitution(value, source),
    ...reviewWord(value, source),
  ])
  if (mistakes.length > 0) throw new KaducredsError('config-wrong', { file, mistakes })
  const { esco, institution, seal, status, trust, viewer, wallet, word } = config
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
    ...(esco && { esco }),
    ...(institution && {
      institution: {
        ...institution,
        ...(institution.logo && { logo: absolute(institution.logo) }),
        ...(institution.diploma && { diploma: absolute(institution.diploma) }),
      },
    }),
    ...(seal && { seal: { ...seal, key: key as unknown as KeyConfig } }),
    ...(status && {
      status: { ...status, register: absolute(status.register ?? 'status-register.jsonl') },
    }),
    ...(trust && { trust: { ...trust, roots: (trust.roots ?? []).map(absolute) } }),
    ...(viewer && { viewer }),
    ...(wallet && { wallet }),
    ...(word && { word }),
  }
}
