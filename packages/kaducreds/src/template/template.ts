import { JsonError, type Places, escapePointer, placesOf, readablePath } from '../data/json-lines.ts'
import { type Mistake, type Place, mistake } from '../data/mistakes.ts'
import { type Credential, isCredential, readCredential } from '../elm/credential.ts'
import { KaducredsError } from '../errors.ts'
import { type Json, type Thing, isThing, listOf } from '../reading/json.ts'
import { hasHoles, holesOf, isBroken, textsOf } from './holes.ts'

/** A credential with holes, and what has to be known of each person to fill them. */
export interface Template {
  credential: Credential
  /** The columns that the table needs. The first one is `id`, which gives a name to the files. */
  columns: readonly TemplateColumn[]
}

export interface TemplateColumn {
  name: string
  /** The cell can be empty: what it says disappears from that credential. */
  optional: boolean
  /** What is written in it is a day. */
  isDay: boolean
}

/** In the model these are an instant. Nobody writes one in a table: they write a day. */
export const DATES: readonly string[] = [
  'applicationDeadline',
  'awardingDate',
  'dateCreated',
  'dateIssued',
  'dateOfBirth',
  'endDate',
  'expiryDate',
  'reviewDate',
  'startDate',
  'valid',
  'issued',
  'issuanceDate',
  'validFrom',
  'validUntil',
  'expirationDate',
]
/** Who forgets a hole here gives to everybody the data of the same person. */
const PERSONAL = [
  'givenName',
  'familyName',
  'patronymicName',
  'fullName',
  'birthName',
  'dateOfBirth',
  'nationalID',
  'identifier',
  'contactPoint',
]

/** It is a credential, and not the data of a programme. */
export function isTemplate(content: Uint8Array): boolean {
  try {
    const value: unknown = JSON.parse(textOf(content))
    return isCredential(isThing(value) && isThing(value['credential']) ? value['credential'] : value)
  } catch {
    return false
  }
}

/** Read a template, or say everything that is wrong: an error `template-wrong`, with its `mistakes`. */
export function readTemplate(content: Uint8Array | string): Template {
  const text = textOf(content)
  let places: Places
  try {
    places = placesOf(text)
  } catch (error) {
    if (!(error instanceof JsonError)) throw error
    const near = (text.split('\n')[error.line - 1] ?? '').trim().slice(0, 60)
    return fail([mistake('json-wrong', { line: error.line }, { hint: error.hint, near })])
  }
  const { credential: given, sealed, draft } = readCredential(text)
  if (sealed) throw new KaducredsError('already-sealed')
  const root = draft ? '/credential' : ''
  const at = (pointer: string): Place => {
    const line = places.lines.get(pointer)
    return { ...(line && { line }), path: readablePath(pointer.slice(root.length)) }
  }

  const credential = withoutItsOwn(given)
  const columns = new Map<string, TemplateColumn>([['id', { name: 'id', optional: false, isDay: false }]])
  const mistakes: Mistake[] = []
  let count = 0
  for (const { text: one, property, pointer } of textsOf(credential, root)) {
    if (isBroken(one)) mistakes.push(mistake('hole-wrong', at(pointer), { value: one }))
    for (const { name, optional, alone } of holesOf(one)) {
      count++
      const known = columns.get(name)
      columns.set(name, {
        name,
        optional: optional && (known?.optional ?? true),
        isDay: (alone && DATES.includes(property)) || (known?.isDay ?? false),
      })
    }
  }
  const id = credential['id']
  if (typeof id === 'string' && !holesOf(id).some(({ name }) => name === 'id'))
    mistakes.push(mistake('hole-without-id', at(`${root}/id`)))
  mistakes.push(
    ...personalDataOf(credential, root).map(({ pointer, name }) =>
      mistake('same-for-all', at(pointer), { name }),
    ),
  )
  if (count === 0) mistakes.push(mistake('holes-missing', {}))
  if (mistakes.length > 0) return fail(mistakes.toSorted((a, b) => (a.line ?? 0) - (b.line ?? 0)))
  return { credential, columns: [...columns.values()] }
}

function fail(mistakes: Mistake[]): never {
  throw new KaducredsError('template-wrong', { mistakes })
}

const textOf = (content: Uint8Array | string): string =>
  (typeof content === 'string' ? content : Buffer.from(content).toString('utf8')).replace(/^\uFEFF/, '')

/**
 * A template is often a credential that somebody has already issued. What was only of that one goes away: who it was, when it was
 * issued, its place in the list of the ones that are revoked, and its picture.
 */
function withoutItsOwn(credential: Credential): Credential {
  const { credentialStatus: _, displayParameter, ...rest } = credential
  const own = ['id', 'issued', 'issuanceDate'].filter(
    (name) => rest[name] !== undefined && !hasHoles(rest[name]),
  )
  const left = Object.fromEntries(Object.entries(rest).filter(([name]) => !own.includes(name)))
  if (!isThing(displayParameter)) return left
  const { individualDisplay: __, ...display } = displayParameter as Thing
  return { ...left, displayParameter: display }
}

function personalDataOf(
  { credentialSubject }: Credential,
  root: string,
): { pointer: string; name: string }[] {
  const isList = Array.isArray(credentialSubject)
  return listOf(credentialSubject as Json).flatMap((person, index) => {
    if (!isThing(person)) return []
    const pointer = `${root}/credentialSubject${isList ? `/${index}` : ''}`
    return PERSONAL.filter((name) => person[name] !== undefined && !hasHoles(person[name])).map((name) => ({
      pointer: `${pointer}/${escapePointer(name)}`,
      name,
    }))
  })
}
