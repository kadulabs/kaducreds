import { readFile } from 'node:fs/promises'
import { type Static, Type } from 'typebox'
import { PlainText, TextSchema, Web, object } from './data/fields.ts'
import { type Mistake, mistake } from './data/mistakes.ts'
import type { Source } from './data/read-json.ts'
import { KaducredsError, reasonOf } from './errors.ts'
import { hasConcept } from './vocabularies.ts'

/** The university, as it is in the configuration. The name, the colour and the logo are called as in Kadu Forms. */
const Color = Type.String({ pattern: '^#[0-9a-fA-F]{6}$' })

export const InstitutionSchema = object('institution', {
  name: TextSchema,
  taxId: PlainText,
  country: Type.String(),
  address: PlainText,
  website: Web,
  color: Type.Optional(Color),
  /** For what has to stand out of the other one. If there is none, it is the same. */
  secondaryColor: Type.Optional(Color),
  logo: Type.Optional(PlainText),
  logoForDark: Type.Optional(Type.Boolean()),
  /** The file of its own cover, that is the first page of the diploma. */
  cover: Type.Optional(PlainText),
  quality: Type.Optional(object('quality', { name: TextSchema, website: Web })),
  timeZone: Type.Optional(Type.String()),
})
export type InstitutionConfig = Static<typeof InstitutionSchema>

export function reviewInstitution(config: unknown, { at }: Source): Mistake[] {
  const { institution } = config as { institution?: InstitutionConfig }
  if (!institution) return []
  const { country, timeZone } = institution
  return [
    ...(hasConcept('country', country)
      ? []
      : [
          mistake('concept-unknown', at('/institution/country'), {
            value: country,
            list: 'country' as const,
          }),
        ]),
    ...(timeZone === undefined || Intl.supportedValuesOf('timeZone').includes(timeZone)
      ? []
      : [mistake('time-zone-unknown', at('/institution/timeZone'), { value: timeZone })]),
  ]
}

export interface Logo {
  /** The content of an SVG or PNG file. */
  image: Uint8Array
  /** It is made for a dark background: on white it would not be seen. */
  forDark: boolean
}

/** Who issues the credentials, with the content of its logo and not only the name of the file. */
export interface Institution extends Omit<InstitutionConfig, 'logo' | 'logoForDark'> {
  logo?: Logo
}

/** What a diploma takes of a university, besides what the credential says. */
export type Look = Pick<Institution, 'color' | 'secondaryColor' | 'logo' | 'cover'>

/** The same limit as in Kadu Forms. */
const MOST_BYTES = 500_000
const PNG = Buffer.from('89504e470d0a1a0a', 'hex')

export async function openInstitution(config: InstitutionConfig): Promise<Institution> {
  const { logo: file, logoForDark = false, ...rest } = config
  if (!file) return rest
  let image: Buffer
  try {
    image = await readFile(file)
  } catch (error) {
    throw new KaducredsError('logo-not-readable', { file, reason: reasonOf(error) })
  }
  if (image.length > MOST_BYTES) throw new KaducredsError('logo-too-big', { file, most: MOST_BYTES })
  // What it is, and not what its name says.
  const isSvg = /<svg[\s>]/.test(image.subarray(0, 4096).toString('utf8'))
  if (!isSvg && !image.subarray(0, PNG.length).equals(PNG))
    throw new KaducredsError('logo-not-an-image', { file })
  return { ...rest, logo: { image, forDark: logoForDark } }
}
