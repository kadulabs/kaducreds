import type { Institution } from '../institution.ts'
import type { Language } from '../languages.ts'
import { type Part, type PartKind, readDocument } from '../reading/document.ts'
import { resultOf, valuesOf, without, withoutDate } from '../reading/fields.ts'
import { briefly, formatsOf } from '../reading/formats.ts'
import { type Thing, plainText } from '../reading/json.ts'
import { capital, nameOfProperty, propertyNames } from '../reading/properties.ts'
import type { Field, Value } from '../reading/reader.ts'
import { USUAL_COLOUR } from './content.ts'
import type { DiplomaContent, Fact, FactName, Paragraph, Section } from './diploma.ts'
import { findIn } from './find.ts'
import { diplomaWords } from './words.ts'

const LOCALES: Record<Language, string> = { es: 'es', en: 'en-GB' }
/** What fits well in a column of facts. */
const SHORT = 70
/** What is not repeated after the first page, if it is the same. */
const IN_THE_FIRST_PAGE = [
  'creditReceived',
  'creditPoint',
  'workload',
  'volumeOfLearning',
  'educationLevel',
  'eqfLevel',
  'grade',
  'awardingDate',
  'dateIssued',
  'validUntil',
  'expirationDate',
]
/** A diploma is shown and printed: the mail and the telephone of the student do not go in it. The other one says nothing. */
const NOT_IN_A_DIPLOMA = ['contactPoint', 'credentialProfiles']

const isAboutWho = ({ kind }: Part): boolean =>
  (['person', 'issuer', 'credential'] satisfies PartKind[] as PartKind[]).includes(kind)
const isWhole = ({ kind }: Part): boolean => kind === 'achievement' || kind === 'claim'

/**
 * What the diploma says of a credential made with another program. It is not as arranged as in the ones of ours, but what the
 * credential says is there, whatever it is. Only of the parts of a degree there is no more than a table, as in ours.
 *
 * `language` is the one in which the credential is read, and `own` the one of the words that are not in it.
 */
export function contentOfAny(
  credential: Thing,
  { language, own }: { language: string; own: Language },
  {
    color = USUAL_COLOUR,
    secondaryColor = color,
    logo,
  }: Pick<Institution, 'color' | 'secondaryColor' | 'logo'> = {},
): DiplomaContent {
  const words = diplomaWords[own]
  const names = propertyNames[own]
  const formats = formatsOf(LOCALES[own])
  const read = readDocument(credential, language)
  const claims = read.parts.filter((part) => !isAboutWho(part))
  const [first] = claims
  const title = read.title?.text ?? first?.name?.text ?? ''
  const student = read.holder?.text ?? ''
  const institution = read.issuer?.text ?? ''
  const until = plainText(credential['validUntil']) ?? plainText(credential['expirationDate'])
  const facts = [
    fact('credits', read.credits),
    fact('work', read.duration),
    ...(claims.length === 1 && first?.grade
      ? [{ name: 'grade' as const, label: words.facts.grade, value: first.grade.text }]
      : []),
    fact('level', read.level),
    fact('date', read.date === undefined ? undefined : { kind: 'date', date: read.date }),
    fact('until', until === undefined ? undefined : { kind: 'date', date: until }),
  ].filter((one) => one !== undefined)
  const shown = new Set(facts.map(({ value }) => value))
  const kinds = new Set(claims.map(({ kind }) => kind))
  const kind = (kinds.size === 1 ? first!.kind : 'achievement') as keyof typeof words.has

  return {
    language,
    institution: { name: institution, color, secondaryColor, ...(logo && { logo }) },
    scope: claims.some(({ parts }) => parts.some(isWhole)) ? 'programme' : 'unit',
    kind: read.category?.text ?? '',
    title,
    certifies: words.certifies,
    student,
    hasPassed: words.has[kind],
    facts,
    notice: words.notice(institution),
    pageOf: words.pageOf,
    sections: [...claims, ...read.parts.filter(isAboutWho)].flatMap((part) => sectionsOf(part)),
    find: (path) => findIn(credential, path, language),
  }

  function fact(name: FactName, value: Value | undefined): Fact | undefined {
    const written = value && write(value)
    const label = name === 'until' ? words.until : words.facts[name]
    return written ? { name, label, value: written } : undefined
  }

  /** A value in words. What has none, such as a picture, is nothing. */
  function write(value: Value): string {
    switch (value.kind) {
      case 'text':
        return value.detail ? `${briefly(value, formats)} (${value.detail})` : briefly(value, formats)!
      case 'concept':
        return capital(value.text)
      case 'boolean':
        return value.value ? words.yes : words.no
      case 'outcome':
        return value.name.text
      case 'period': {
        const [from, to] = [value.from, value.until].map((day) => day && formats.day(day))
        return from && to ? words.period(from, to) : from || to || ''
      }
      case 'group': {
        const inside = value.fields.map(({ name, values }) => [nameOfProperty(name, names), writeAll(values)])
        return [value.name?.text, ...inside.flatMap(([name, text]) => (text ? `${name}: ${text}` : []))]
          .filter(Boolean)
          .join(' · ')
      }
      default:
        return briefly(value, formats) ?? ''
    }
  }

  function writeAll(values: readonly Value[]): string {
    return values.map(write).filter(Boolean).join(', ')
  }

  function sectionsOf(part: Part, around?: Part): Section[] {
    const wholes = part.parts.filter(isWhole)
    const others = part.parts.filter((one) => !isWhole(one))
    const tests = part.kind === 'assessment' ? others.map((test) => ({ test, ...resultOf(test, part) })) : []
    const hasTable = tests.length > 0 && tests.every((one) => one.others.length === 0 && one.test.grade)
    const outcomes = part.fields.flatMap(({ values }) => values.filter((value) => value.kind === 'outcome'))
    const hidden = ['title', ...NOT_IN_A_DIPLOMA, ...(hasTable ? ['grade'] : [])]
    const titled = (texts: readonly Entry[]) => layEntries(words.parts[part.kind], texts)
    return [
      ...titled([
        ...namesOf(part, part === first),
        ...withoutDate(without(part.fields, ...hidden), around?.date).flatMap(said),
      ]),
      ...(outcomes.length > 0 ? [outcomesSection(outcomes)] : []),
      ...(wholes.length > 0 ? [wholesSection(wholes)] : []),
      ...(hasTable ? [testsSection(tests, part)] : others.flatMap((one) => sectionsOf(one, part))),
    ]
  }

  /** How it is called, which the model can say in two places, and what is not one of its fields. */
  function namesOf({ name, category, code, fields }: Part, isFirst: boolean): Entry[] {
    const called = [name?.text, ...valuesOf(fields, 'title').map(write)]
    const texts = [...new Set(called)].filter((one) => one !== undefined && ![title, student].includes(one))
    return [
      ...(texts.length > 0 ? [{ label: words.name, texts: texts as string[] }] : []),
      ...(category && !isFirst ? [{ label: nameOfProperty('category', names), texts: [category.text] }] : []),
      ...(code === undefined ? [] : [{ label: nameOfProperty('identifier', names), texts: [code] }]),
    ]
  }

  function said({ name, values }: Field): Entry[] {
    const label = nameOfProperty(name, names)
    // Both together are the name that is already said.
    if (['givenName', 'familyName'].includes(name) && values.every((one) => student.includes(write(one))))
      return []
    const notes = values.filter((value) => value.kind === 'text' && value.topic !== undefined)
    const rest = values.filter((value) => value.kind !== 'outcome' && !notes.includes(value))
    const areConcepts = rest.every(({ kind: one }) => one === 'concept')
    const texts = (areConcepts ? [writeAll(rest)] : rest.map(write)).filter(Boolean)
    const isShown = IN_THE_FIRST_PAGE.includes(name) && texts.every((text) => shown.has(text))
    return [
      ...(texts.length > 0 && !isShown ? [{ label, texts }] : []),
      ...notes.flatMap((note) => (note.kind === 'text' ? { label: note.topic!, texts: [note.text] } : [])),
    ]
  }

  function outcomesSection(outcomes: readonly Extract<Value, { kind: 'outcome' }>[]): Section {
    return {
      type: 'outcomes',
      title: words.sections.outcomes,
      skillsLabel: words.skills,
      outcomes: outcomes.map(({ name, code = '', type = '', skills, fields }) => ({
        code,
        kind: capital(type),
        text: [name.text, ...fields.map(({ values }) => writeAll(values))].filter(Boolean).join(' · '),
        skills: skills.map(write).filter(Boolean),
      })),
    }
  }

  function wholesSection(wholes: readonly Part[]): Section {
    const has = (name: 'credits' | 'date' | 'grade'): string =>
      wholes.some((one) => one[name] !== undefined) ? words.units[name] : ''
    return {
      type: 'units',
      title: words.sections.units,
      columns: { unit: words.units.unit, credits: has('credits'), date: has('date'), grade: has('grade') },
      units: wholes.map(({ code = '', short, name, credits, date, grade }) => ({
        code,
        title: (short ?? name)?.text ?? '',
        credits: credits?.kind === 'credits' ? credits.points : '',
        date: date === undefined ? '' : formats.day(date),
        grade: grade?.text ?? '',
      })),
    }
  }

  function testsSection(
    tests: readonly { test: Part; weight: string | undefined }[],
    { fields }: Part,
  ): Section {
    const { part, weight, grade, total } = words.assessment
    const final = writeAll(valuesOf(fields, 'grade'))
    return {
      type: 'assessment',
      title: words.sections.grades,
      columns: { part, weight: tests.some((one) => one.weight) ? weight : '', grade },
      parts: tests.map(({ test, weight: counts }) => ({
        text: test.name?.text ?? '',
        ...(counts && { weight: counts }),
        grade: test.grade!.text,
      })),
      ...(final && { total: { label: total, grade: final } }),
    }
  }
}

interface Entry {
  label: string
  texts: string[]
}

/** The short ones in columns and, after them, the long ones. */
function layEntries(title: string, entries: readonly Entry[]): Section[] {
  const facts: Fact[] = []
  const texts: Paragraph[] = []
  for (const { label, texts: all } of entries) {
    const together = all.join(', ')
    if (together.length <= SHORT) facts.push({ label, value: together })
    else texts.push(...all.map((text, index) => ({ heading: index === 0 ? label : '', text })))
  }
  if (facts.length > 0) return [{ type: 'facts', title, facts, ...(texts.length > 0 && { texts }) }]
  return texts.length > 0 ? [{ type: 'texts', title, texts }] : []
}
