import { contentOfAny } from './diploma/content-of-any.ts'
import type { DiplomaContent } from './diploma/diploma.ts'
import type { Design } from './design/design.ts'
import { reviewDiplomas } from './design/review.ts'
import { designOf, drawPages, drawPdf } from './diploma/render.ts'
import { type Credential, readCredential } from './elm/credential.ts'
import { contextUrls } from './elm/validate.ts'
import { KaducredsError } from './errors.ts'
import type { Institution } from './institution.ts'
import { genericKind, momentOf, newId } from './issue/build-credential.ts'
import { node } from './issue/elm.ts'
import { type Pictures, withPictures } from './issue/pictures.ts'
import { type Language, languages } from './languages.ts'
import { type Thing, hasType, isThing, listOf, thingsOf } from './reading/json.ts'
import { languageOf, languagesOf } from './reading/languages.ts'
import { type StatusRegister, withStatus } from './status/register.ts'
import { hasHoles } from './template/holes.ts'
import { concept, hasConcept } from './vocabularies.ts'

export interface PrepareOptions {
  /** Its colour and its logo go in the diploma, or its own design. The name is the one that the credential says. */
  institution?: Pick<Institution, 'color' | 'logo' | 'diploma'> | undefined
  /** So that it can be revoked: it says where to ask for it, and which is its place in that list. */
  status?: StatusRegister | undefined
  /** When it is issued. */
  now?: Date
}

export interface PreparedCredential {
  /** Ready to be sealed. If it already had everything, it is the same one. */
  credential: Credential
  /** The properties that it did not have. */
  added: string[]
  /** The diploma in all its languages, if it is the one that has been drawn here. */
  drawPdf?: () => Promise<Uint8Array>
}

/** In another language, the words that are not in the credential are these ones. */
const WITHOUT_OURS: Language = 'en'
const isOurs = (language: string): language is Language => (languages as readonly string[]).includes(language)

/**
 * Put in a credential made with another program what it needs to be sealed and it does not have: the diploma, that is
 * obligatory and hard to make, and what is the same in all of them. What it has is never changed.
 */
export async function prepareCredential(
  content: Uint8Array | string | object,
  options: PrepareOptions = {},
): Promise<PreparedCredential> {
  // In it, somebody would be called `{{name}}`, and a seal cannot be taken back.
  if (hasHoles(readCredential(content).credential)) throw new KaducredsError('credential-with-holes')
  const design = await designOf(options.institution)
  if (design) await reviewDiplomas(design, [{ name: '', contents: await contentsFor(content, options) }])
  return prepareWith((one) => drawPages(one, design), content, options, design)
}

/** What the diploma is going to say, in each language. Nothing if the credential already has its own. */
export async function contentsFor(
  content: Uint8Array | string | object,
  { institution, now }: Omit<PrepareOptions, 'status'> = {},
): Promise<DiplomaContent[]> {
  const contents: DiplomaContent[] = []
  const write = async (one: DiplomaContent): Promise<Uint8Array[]> => {
    contents.push(one)
    return []
  }
  await prepareWith(write, content, { institution, ...(now && { now }) })
  return contents
}

/** `draw` makes the pages of the diploma. With a `design`, the PDF has it too. */
export async function prepareWith(
  draw: (content: DiplomaContent) => Promise<Uint8Array[]>,
  content: Uint8Array | string | object,
  { institution, status, now = new Date() }: PrepareOptions = {},
  design?: Design,
): Promise<PreparedCredential> {
  const { credential: given, sealed } = readCredential(content)
  if (sealed) throw new KaducredsError('already-sealed')
  const added: string[] = []
  const complete = <Any extends object>(thing: Any, usual: Record<string, unknown>): Any => {
    const missing = Object.entries(usual).filter(
      ([name, value]) => value !== undefined && listOf(thing[name as keyof Any]).length === 0,
    )
    added.push(...missing.map(([name]) => name))
    return missing.length === 0 ? thing : { ...thing, ...Object.fromEntries(missing) }
  }

  const said = conceptsOf(given)
  /** One of a vocabulary, as the credential already writes it: with two names, such as «Español» and «español», it is not valid. */
  const asItSays = <Any extends { id: string }>(one: Any): Any => (said.get(one.id) as Any | undefined) ?? one
  const languageConcept = (language: string) => asItSays(concept('language', language))

  const kind = genericKind()
  const issued = given['issued'] ?? given['issuanceDate'] ?? momentOf(now)
  let credential = complete(given, {
    '@context': contextUrls,
    id: newId(),
    ...kind,
    credentialProfiles: asItSays(kind.credentialProfiles),
    issued,
    issuanceDate: issued,
    validFrom: issued,
  })

  const [display = node('DisplayParameter', {}) as Thing] = thingsOf(given.displayParameter)
  const spoken = spokenIn(given, display)
  const concepts = spoken.filter((one) => hasConcept('language', one)).map(languageConcept)
  const displayParameter = complete(display, {
    title: titleOf(given),
    primaryLanguage: concepts[0],
    language: concepts.length > 0 ? concepts : undefined,
  })
  if (displayParameter !== display) credential = { ...credential, displayParameter }

  let pdf: PreparedCredential['drawPdf']
  if (listOf(display['individualDisplay']).length === 0) {
    const ours = spoken.filter(isOurs).map((language) => ({ language, own: language }))
    const drawn = ours.length > 0 ? ours : [{ language: spoken[0] ?? WITHOUT_OURS, own: WITHOUT_OURS }]
    const contents = drawn.map((one) => contentOfAny(credential, one, institution))
    const pictures: Pictures[] = []
    for (const [index, { language }] of drawn.entries())
      pictures.push({
        language: hasConcept('language', language)
          ? languageConcept(language)
          : (displayParameter['primaryLanguage'] as object),
        pages: await draw(contents[index]!),
      })
    credential = { ...credential, ...withPictures({ displayParameter }, pictures) } as Credential
    added.push('individualDisplay')
    pdf = () => drawPdf(contents, { design })
  }

  if (status && listOf(credential.credentialStatus).length === 0) {
    credential = await withStatus({ ...credential, id: String(credential['id']) }, status)
    added.push('credentialStatus')
  }
  return { credential, added, ...(pdf && { drawPdf: pdf }) }
}

/** The words of the vocabularies that a credential uses, by their identifier. */
function conceptsOf(value: unknown, found = new Map<string, Thing>()): Map<string, Thing> {
  if (isThing(value) && hasType(value, 'Concept') && value['prefLabel']) found.set(String(value['id']), value)
  if (typeof value === 'object' && value !== null)
    for (const one of Object.values(value)) conceptsOf(one, found)
  return found
}

/** The languages that it says that it has or, if it says nothing, the ones of its texts. The main one is the first. */
function spokenIn(credential: Thing, display: Thing): string[] {
  const said = [display['primaryLanguage'], ...listOf(display['language'])].flatMap(
    (one) => languageOf(one) ?? [],
  )
  return said.length > 0 ? [...new Set(said)] : languagesOf(credential)
}

/** The one of what it is for. */
function titleOf({ credentialSubject }: Credential): unknown {
  const [claim] = thingsOf(credentialSubject).flatMap(({ hasClaim }) => thingsOf(hasClaim))
  return claim?.['title'] ?? thingsOf(claim?.['specifiedBy'])[0]?.['title']
}
