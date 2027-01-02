import { type Json, type Thing, hasType, isThing, listOf, plainText, thingsOf } from './json.ts'
import { type Written, isTranslations, languageOf, readTexts } from './languages.ts'
import { pictureOf } from './pictures.ts'

/** What a property says. The page chooses how it is seen, and writes the dates and the numbers as people do. */
export type Value =
  /** `detail` is what helps to understand it: of which country is a number, for example. `topic` is what a note is about. */
  | ({ kind: 'text'; detail?: string; topic?: string } & Written)
  | ({ kind: 'link'; href: string } & Written)
  /** A word of a vocabulary, with the address where it is explained. */
  | ({ kind: 'concept'; href?: string } & Written)
  | { kind: 'date'; date: string }
  | { kind: 'period'; from?: string; until?: string }
  | { kind: 'duration'; duration: string }
  | { kind: 'boolean'; value: boolean }
  | { kind: 'credits'; points: string; framework: string }
  | { kind: 'picture'; source: string }
  | { kind: 'outcome'; name: Written; code?: string; type?: string; skills: Value[]; fields: Field[] }
  | { kind: 'group'; name?: Written; fields: Field[] }

/** `name` is the one that it has in the European model. */
export interface Field {
  name: string
  values: Value[]
}

/** Of a thing that can be said in a few words: those words, and the properties from which they come. */
interface Head {
  values: Value[]
  used: string[]
}

const DATE = /^\d{4}-\d\d-\d\d(T[\d:.]+(Z|[+-]\d\d:?\d\d)?)?$/
const DURATION = /^P(?=.)(\d+Y)?(\d+M)?(\d+W)?(\d+D)?(T(?=.)(\d+H)?(\d+M)?(\d+(\.\d+)?S)?)?$/
const NAMES = ['title', 'legalName', 'prefLabel', 'fullName']
/** Without a name of their own, they only say where the other ones are. */
const ENVELOPES = ['ContactPoint', 'Location', 'Address']
/** First what anybody asks. What is not here goes after, in the order of the credential. */
const ORDER = [
  'givenName familyName patronymicName birthName altLabel identifier nationalID dateOfBirth placeOfBirth gender',
  'citizenshipCountry registration eIDASIdentifier vatIdentifier taxIdentifier location contactPoint',
  'description grade awardingBody awardingDate dateIssued temporal creditReceived creditPoint educationLevel eqfLevel',
  'nqfLevel volumeOfLearning workload maximumDuration thematicArea educationSubject language mode learningSetting',
  'learningOutcomeSummary learningOutcome entryRequirement targetGroup gradingScheme assessedBy idVerification',
  'hasPart isPartOf additionalNote homepage supplementaryDocument',
]
  .join(' ')
  .split(' ')

/** What a credential says twice, if it is the same: what was obtained, and what anybody obtains. */
const TWINS: readonly (readonly [string, string])[] = [
  ['creditReceived', 'creditPoint'],
  ['workload', 'volumeOfLearning'],
  ['dateIssued', 'awardingDate'],
  ['issued', 'issuanceDate'],
]

/** In the vocabularies, its name is so long that nobody knows that it is this one. */
const ECTS = 'http://data.europa.eu/snb/education-credit/6fcec5c5af'

const propertiesOf = (thing: Thing): string[] =>
  Object.keys(thing).filter((name) => name !== 'id' && name !== 'type' && name !== '@context')

/**
 * Reads the things of a credential in one language. It knows what it has already said of each one: a credential says
 * many times the same ones, and it can also go round in circles.
 */
export class Reader {
  readonly #language: string
  readonly #things = new Map<string, Thing>()
  readonly #said = new Map<string, Set<string>>()

  constructor(credential: Thing, language: string) {
    this.#language = language
    this.#index(credential)
  }

  /** The most complete one with each identifier. */
  #index(value: Json): void {
    if (Array.isArray(value)) return value.forEach((one) => this.#index(one))
    if (!isThing(value)) return
    const id = plainText(value['id'])
    const known = id === undefined ? undefined : this.#things.get(id)
    if (id !== undefined && propertiesOf(value).length > (known ? propertiesOf(known).length : 0))
      this.#things.set(id, value)
    Object.values(value).forEach((one) => this.#index(one))
  }

  /** The things, and not only the identifiers of the ones that are in another place. */
  find(value: Json): Thing[] {
    return listOf(value).flatMap<Thing>((one) => {
      if (typeof one === 'string') return this.#things.get(one) ?? []
      if (!isThing(one)) return []
      return propertiesOf(one).length > 0 ? one : (this.#things.get(String(one['id'])) ?? one)
    })
  }

  /** All that is known of something: it can be more complete in another place. */
  versionsOf(thing: Thing): Thing[] {
    const other = this.#things.get(String(thing['id']))
    return other && other !== thing ? [thing, other] : [thing]
  }

  texts(...values: Json[]): Written[] {
    return values.flatMap((value) => readTexts(value, this.#language))
  }

  nameOf(thing: Thing): Written | undefined {
    return this.texts(...NAMES.map((name) => thing[name]))[0]
  }

  /** What has not been said of it yet. From now on, it is said. */
  news(thing: Thing): Thing {
    const id = plainText(thing['id'])
    if (id === undefined) return thing
    const said = this.#said.get(id) ?? new Set()
    this.#said.set(id, said)
    const fresh = propertiesOf(thing).filter((name) => {
      const text = `${name}=${contentOf(thing[name])}`
      return !said.has(text) && said.add(text)
    })
    return Object.fromEntries(fresh.map((name) => [name, thing[name]]))
  }

  /** What is said of something, without some of its properties. */
  fields(thing: Thing, hidden: readonly string[] = []): Field[] {
    return inOrder(
      propertiesOf(thing)
        .filter((name) => !hidden.includes(name))
        .map((name) => ({ name, values: this.values(thing[name]) })),
    )
  }

  values(value: Json): Value[] {
    if (Array.isArray(value)) return value.flatMap((one) => this.values(one))
    if (typeof value === 'boolean') return [{ kind: 'boolean', value }]
    if (isTranslations(value)) return this.texts(value).map((text) => ({ kind: 'text', ...text }))
    if (isThing(value)) return this.find(value).flatMap((thing) => this.#thing(thing))
    // An identifier can be written alone, and what it is of can be in another place of the credential.
    const [known] = this.find(value)
    if (known) return this.#thing(known)
    const text = plainText(value)
    return text === undefined ? [] : [fromText(text)]
  }

  #thing(thing: Thing): Value[] {
    if (hasType(thing, 'Concept')) return [this.concept(thing)]
    const id = plainText(thing['id'])
    if (propertiesOf(thing).length === 0) return id === undefined ? [] : [fromText(id)]

    const fresh = this.news(thing)
    const { values, used } = this.#head(thing)
    const fields = this.fields(fresh, used)
    if (fields.length === 0) return values
    const [head] = values
    if (head?.kind === 'outcome') return [{ ...head, fields }]
    if (!head && fields.length === 1 && hasType(thing, ...ENVELOPES)) return fields[0]!.values
    // What can only be a name is one. The others, such as a picture, are said before the rest.
    if (head?.kind === 'text' && values.length === 1) {
      const { kind: _, ...name } = head
      return [{ kind: 'group', name, fields }]
    }
    return [...values, { kind: 'group', fields }]
  }

  #head(thing: Thing): Head {
    const text = (name: string): string | undefined => plainText(thing[name])
    const named = (): Head => {
      const name = this.nameOf(thing)
      const used = NAMES.find((property) => this.texts(thing[property]).length > 0)
      return headOf(name && { kind: 'text', ...name }, used ?? '')
    }

    if (hasType(thing, 'Note')) {
      const [topic] = this.find(thing['subject']).flatMap((subject) => this.texts(subject['prefLabel']))
      return {
        values: this.texts(thing['noteLiteral']).map((written) => ({
          kind: 'text',
          ...written,
          ...(topic && { topic: topic.text }),
        })),
        used: ['noteLiteral', 'noteFormat', 'subject'],
      }
    }
    if (hasType(thing, 'Identifier', 'LegalIdentifier')) {
      const notation = text('notation')
      const detail = [text('schemeName'), ...this.#labels(thing['spatial'])].filter(Boolean).join(' · ')
      const value = notation && { kind: 'text' as const, text: notation, ...(detail && { detail }) }
      return headOf(value || undefined, 'notation', 'schemeName', 'spatial')
    }
    if (hasType(thing, 'Address')) {
      const [address] = this.find(thing['fullAddress']).flatMap((note) => this.texts(note['noteLiteral']))
      const country = this.#labels(thing['countryCode']).join(', ')
      const detail = country && !address?.text.includes(country) ? { detail: country } : {}
      return headOf(address && { kind: 'text', ...address, ...detail }, 'fullAddress', 'countryCode')
    }
    if (hasType(thing, 'WebResource')) {
      const address = text('contentURL')
      const link = address === undefined ? undefined : fromText(address)
      const name = this.texts(thing['title'])[0]
      return headOf(link?.kind === 'link' && name ? { ...link, ...name } : link, 'contentURL', 'title')
    }
    if (hasType(thing, 'Mailbox')) return headOf(fromText(text('id') ?? ''))
    if (hasType(thing, 'Phone')) {
      const number = text('phoneNumber')
      return headOf(number === undefined ? undefined : { kind: 'text', text: number }, 'phoneNumber')
    }
    if (hasType(thing, 'Amount')) {
      const amount = [text('value'), ...this.#labels(thing['unit'])].filter(Boolean).join(' ')
      return headOf(amount ? { kind: 'text', text: amount } : undefined, 'value', 'unit')
    }
    if (hasType(thing, 'PeriodOfTime')) {
      const [from, until] = [text('startDate'), text('endDate')]
      const period = { kind: 'period' as const, ...(from && { from }), ...(until && { until }) }
      return headOf(from || until ? period : undefined, 'startDate', 'endDate')
    }
    if (hasType(thing, 'CreditPoint')) return headOf(this.credits(thing), 'point', 'framework')
    if (hasType(thing, 'MediaObject')) {
      const source = pictureOf(thing)
      const used = ['content', 'contentType', 'contentEncoding', 'contentSize']
      // Another kind of file. It is said that it is there, and it is never opened: it can be anything.
      const type = this.#labels(thing['contentType']).join(', ') || '…'
      const name = this.nameOf(thing)
      return source
        ? headOf({ kind: 'picture', source }, ...used)
        : headOf(
            { kind: 'text', ...(name ?? { text: type }), ...(name && { detail: type }) },
            ...used,
            'title',
          )
    }
    if (hasType(thing, 'LearningOutcome')) return this.#outcome(thing, named())
    return named()
  }

  #outcome(thing: Thing, { values: [name], used }: Head): Head {
    if (name?.kind !== 'text') return { values: [], used: [] }
    const code = codeOf(thing)
    const type = this.#labels(thing['dcType']).join(', ')
    const { kind: _, ...written } = name
    return {
      values: [
        {
          kind: 'outcome',
          name: written,
          ...(code !== undefined && { code }),
          ...(type && { type }),
          skills: this.values([thing['relatedESCOSkill'], thing['relatedSkill']]),
          fields: [],
        },
      ],
      used: [
        ...used,
        'dcType',
        'relatedESCOSkill',
        'relatedSkill',
        ...(code === undefined ? [] : ['identifier']),
      ],
    }
  }

  concept(thing: Thing): Value {
    const id = plainText(thing['id'])
    const code = id?.split('/').pop()
    const [name = { text: plainText(thing['notation']) ?? code ?? '…' }] = this.texts(thing['prefLabel'])
    const link = id === undefined ? undefined : fromText(id)
    // Some only put `SPA`, and that is not the name of a language.
    if (name.text === code && id?.includes('/authority/language/')) {
      const language = languageOf(id)
      const known = language && new Intl.DisplayNames([this.#language], { type: 'language' }).of(language)
      if (known) return { kind: 'concept', text: known }
    }
    return { kind: 'concept', ...name, ...(link?.kind === 'link' && { href: link.href }) }
  }

  credits(thing: Thing): Value | undefined {
    const points = plainText(thing['point'])
    if (points === undefined) return undefined
    const isEcts = thingsOf(thing['framework']).some(({ id }) => id === ECTS)
    return {
      kind: 'credits',
      points,
      framework: isEcts ? 'ECTS' : this.#labels(thing['framework']).join(', '),
    }
  }

  #labels(concepts: Json): string[] {
    return listOf(concepts).flatMap((one) => {
      const [concept] = typeof one === 'string' ? [this.find(one)[0] ?? { id: one }] : this.find(one)
      return concept ? (this.concept(concept) as Written).text : []
    })
  }
}

/** The same things said twice have different identifiers if they are only of the file. */
const contentOf = (value: Json): string =>
  JSON.stringify(value, (_, inside: Json) =>
    isThing(inside) && propertiesOf(inside).length > 0 && String(inside['id']).startsWith('urn:')
      ? { ...inside, id: undefined }
      : inside,
  )

/** The code of something, if it is the only identifier and it is only that. */
export function codeOf(thing: Thing): string | undefined {
  const [identifier, ...others] = listOf(thing['identifier'])
  if (others.length > 0 || !isThing(identifier)) return undefined
  return propertiesOf(identifier).every((name) => name === 'notation')
    ? plainText(identifier['notation'])
    : undefined
}

const headOf = (value: Value | undefined, ...used: string[]): Head => ({
  values: value ? [value] : [],
  used: value ? used : [],
})

/** Only the addresses of webs, mails and telephones can be opened: one of `javascript:` is a program. */
function fromText(text: string): Value {
  if (DATE.test(text)) return { kind: 'date', date: text }
  if (DURATION.test(text)) return { kind: 'duration', duration: text }
  if (/^https?:\/\/\S+$/i.test(text) && URL.canParse(text)) return { kind: 'link', text, href: text }
  if (/^(mailto|tel):\S+$/i.test(text))
    return { kind: 'link', text: text.slice(text.indexOf(':') + 1), href: text }
  return { kind: 'text', text }
}

/** Together what has the same name, without what is repeated or empty. */
export function inOrder(fields: readonly Field[]): Field[] {
  const byName = new Map<string, Map<string, Value>>()
  for (const { name, values } of fields) {
    const known = byName.get(name) ?? new Map<string, Value>()
    byName.set(name, known)
    for (const value of values) known.set(JSON.stringify(value), value)
  }
  for (const [name, twin] of TWINS) if (isSame(byName.get(name), byName.get(twin))) byName.delete(twin)
  const position = ({ name }: Field): number => (ORDER.includes(name) ? ORDER.indexOf(name) : ORDER.length)
  return [...byName]
    .map(([name, values]) => ({ name, values: [...values.values()] }))
    .filter(({ values }) => values.length > 0)
    .toSorted((one, other) => position(one) - position(other))
}

const isSame = (one: Map<string, Value> | undefined, other: Map<string, Value> | undefined): boolean =>
  one !== undefined && other !== undefined && [...one.keys()].join() === [...other.keys()].join()
