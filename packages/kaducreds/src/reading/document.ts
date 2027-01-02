import { type Json, type Thing, hasType, plainText, thingsOf } from './json.ts'
import type { Written } from './languages.ts'
import { type Diploma, diplomaOf } from './pictures.ts'
import { type Field, Reader, type Value, codeOf, inOrder } from './reader.ts'

export type PartKind =
  'person' | 'achievement' | 'assessment' | 'activity' | 'entitlement' | 'claim' | 'issuer' | 'credential'

export interface Part {
  /** Each one has a different one, that is the same in all the languages. */
  id: string
  kind: PartKind
  name?: Written
  /** A shorter name, for a list. */
  short?: Written
  /** `Título de experto`, if it says so. */
  category?: Written
  code?: string
  grade?: Written
  credits?: Value
  date?: string
  /** All the rest. */
  fields: Field[]
  parts: Part[]
}

/** A credential as a person reads it: who has it, what for, and how it was obtained. */
export interface ReadCredential {
  title?: Written
  category?: Written
  description?: Written
  holder?: Written
  issuer?: Written
  date?: string
  credits?: Value
  /** How many hours, for example. */
  duration?: Value
  /** In the European framework of qualifications. */
  level?: Value
  diploma?: Diploma
  parts: Part[]
}

const KINDS: readonly (readonly [PartKind, ...string[]])[] = [
  ['achievement', 'LearningAchievement', 'Qualification'],
  ['assessment', 'LearningAssessment'],
  ['activity', 'LearningActivity'],
  ['entitlement', 'LearningEntitlement'],
]
/** What explains something and is as long as it. */
const CHILDREN = ['hasPart', 'provenBy', 'influencedBy', 'entitlesTo']
/** It is for programs, or it is in another place of the page. */
const NOT_ABOUT_IT = [
  'credentialSchema',
  'credentialStatus',
  'credentialSubject',
  'displayParameter',
  'issuer',
  'proof',
]
const HEADING = ['title', 'individualDisplay', 'language', 'primaryLanguage']

/** Read it in a language. Everything that it says is somewhere, and only once. */
export function readDocument(credential: Thing, language: string): ReadCredential {
  const reader = new Reader(credential, language)
  const ids = new Map<PartKind, number>()
  const [display = {}] = thingsOf(credential['displayParameter'])
  const subjects = reader.find(credential['credentialSubject'])
  const [main] = subjects.flatMap((subject) => reader.find(subject['hasClaim']))
  const [specification] = reader.find(main?.['specifiedBy'])
  const [process] = reader.find(main?.['awardedBy'])
  const [issuer] = reader.find(credential['issuer'])

  // Who issues it is in all the places. What is known of them is said in their own.
  const issuerPart = issuer && simplePart('issuer', issuer, ['legalName'])
  const people = subjects.map((subject) => simplePart('person', subject, ['fullName', 'hasClaim']))
  const claims = subjects.flatMap((subject) =>
    related(subject, ['hasClaim']).flatMap((claim) => part(claim, [])),
  )
  const about = aboutTheCredential()

  const [title] = reader.texts(display['title'], main?.['title'])
  const [category] = reader.texts(specification?.['category'])
  const [description] = reader.texts(
    specification?.['description'],
    main?.['description'],
    display['description'],
  )
  const [holder] = subjects.flatMap((subject) => personName(subject) ?? [])
  const issuerName = issuer && reader.nameOf(issuer)
  const date = [process?.['awardingDate'], credential['validFrom'], credential['issued']]
    .map(plainText)
    .find(Boolean)
  const credits = creditsOf(main, specification)
  const [duration] = reader.values([main?.['workload'], specification?.['volumeOfLearning']])
  const [level] = reader.values([
    main?.['eqfLevel'],
    specification?.['eqfLevel'],
    specification?.['educationLevel'],
  ])
  const diploma = diplomaOf(display, language)
  return {
    ...(title && { title }),
    ...(category && { category }),
    ...(description && { description }),
    ...(holder && { holder }),
    ...(issuerName && { issuer: issuerName }),
    ...(date && { date }),
    ...(credits && { credits }),
    ...(duration && { duration }),
    ...(level && { level }),
    ...(diploma && { diploma }),
    parts: [...people, ...claims, ...(issuerPart ? [issuerPart] : []), ...about],
  }

  function newId(kind: PartKind): string {
    const number = (ids.get(kind) ?? 0) + 1
    ids.set(kind, number)
    return `${kind}-${number}`
  }

  function personName(person: Thing): Written | undefined {
    const [full] = reader.texts(person['fullName'])
    if (full) return full
    const names = [person['givenName'], person['familyName']].flatMap((name) => reader.texts(name)[0] ?? [])
    return names.length > 0 ? { text: names.map(({ text }) => text).join(' ') } : undefined
  }

  function simplePart(kind: PartKind, thing: Thing, hidden: readonly string[]): Part {
    const name = kind === 'person' ? personName(thing) : reader.nameOf(thing)
    const fields = inOrder(
      reader.versionsOf(thing).flatMap((version) => reader.fields(reader.news(version), hidden)),
    )
    return { id: newId(kind), kind, ...(name && { name }), fields, parts: [] }
  }

  function aboutTheCredential(): Part[] {
    const fields = inOrder([...reader.fields(credential, NOT_ABOUT_IT), ...reader.fields(display, HEADING)])
    return fields.length > 0 ? [{ id: newId('credential'), kind: 'credential', fields, parts: [] }] : []
  }

  function related(thing: Thing, properties: readonly string[] = CHILDREN): Thing[] {
    return properties.flatMap((property) => reader.find(thing[property]))
  }

  /** What a part consists of can be only in what the whole consists of: then, it is the one with the same name. */
  function specifiedIn(wholes: readonly Thing[], claim: Thing): Thing {
    const claimName = reader.nameOf(claim)?.text
    if ('specifiedBy' in claim || claimName === undefined) return claim
    const found = wholes
      .flatMap((whole) => related(whole))
      .find((one) => reader.nameOf(one)?.text === claimName)
    return found ? { ...claim, specifiedBy: found } : claim
  }

  /**
   * What was achieved, together with what it consists of and who gives it, that are other things in the model. `above`
   * are the ones of the parts where it is.
   */
  function part(claim: Thing, above: readonly Thing[]): Part[] {
    const fresh = reader.news(claim)
    // It is in another place.
    if (Object.keys(fresh).length === 0) return []
    const kind = KINDS.find(([, ...types]) => hasType(claim, ...types))?.[0] ?? 'claim'
    const id = newId(kind)
    const specifications = reader.find(claim['specifiedBy'])
    const processes = reader.find(claim['awardedBy'])
    const children = related(claim).map((child) => specifiedIn(specifications, child))
    const parts = children.flatMap((child) => part(child, [...above, ...specifications, ...processes]))
    const around = [...above, ...children.flatMap((child) => reader.find(child['specifiedBy']))]
    const [specified] = specifications
    const [name] = reader.texts(claim['title'], specified?.['title'])
    const [short] = reader.texts(specified?.['altLabel'])
    const [type] = reader.texts(specified?.['category'])
    const code = (specified && codeOf(specified)) ?? codeOf(claim)
    const isSaid = (thing: Thing): string[] => [
      ...(reader.texts(thing['title'])[0]?.text === name?.text ? ['title'] : []),
      ...(code !== undefined && codeOf(thing) === code ? ['identifier'] : []),
      ...(thing === specified && reader.texts(thing['category']).length === 1 ? ['category'] : []),
    ]
    const fields = inOrder([
      ...specifications.flatMap((one) => reader.fields(withoutThose(reader.news(one), around), isSaid(one))),
      ...reader.fields(fresh, [...CHILDREN, 'specifiedBy', 'awardedBy', ...isSaid(claim)]),
      ...without(processes, above).flatMap((one) => reader.fields(one)),
    ])
    return [
      {
        id,
        kind,
        ...(name && { name }),
        ...(short && { short }),
        ...(type && { category: type }),
        ...(code !== undefined && { code }),
        ...summaryOf(claim, specified, processes[0]),
        fields,
        parts,
      },
    ]
  }

  /** Without the parts that it is known that it has, because they are the ones that are next to it. */
  function withoutThose(specified: Thing, others: readonly Thing[]): Thing {
    const names = [...CHILDREN, 'isPartOf'].filter((name) => name in specified)
    return {
      ...specified,
      ...Object.fromEntries(names.map((name) => [name, without(reader.find(specified[name]), others)])),
    }
  }

  function summaryOf(
    claim: Thing,
    specified: Thing | undefined,
    given: Thing | undefined,
  ): Pick<Part, 'grade' | 'credits' | 'date'> {
    const assessments = reader.find(claim['provenBy'])
    const graded = claim['grade'] ?? (assessments.length === 1 ? assessments[0]!['grade'] : undefined)
    const [grade] = reader.find(graded).flatMap((note) => reader.texts(note['noteLiteral']))
    const obtained = creditsOf(claim, specified)
    const day = plainText(claim['dateIssued']) ?? plainText(given?.['awardingDate'])
    return { ...(grade && { grade }), ...(obtained && { credits: obtained }), ...(day && { date: day }) }
  }

  function creditsOf(claim: Thing | undefined, specified: Thing | undefined): Value | undefined {
    const credit: Json = claim?.['creditReceived'] ?? specified?.['creditPoint']
    return reader.find(credit).flatMap((one) => reader.credits(one) ?? [])[0]
  }
}

/** The ones that are not one of the others. */
function without(things: readonly Thing[], others: readonly Thing[]): Thing[] {
  const ids = new Set(others.map(({ id }) => id))
  return things.filter(
    (thing) => !others.includes(thing) && (thing['id'] === undefined || !ids.has(thing['id'])),
  )
}
