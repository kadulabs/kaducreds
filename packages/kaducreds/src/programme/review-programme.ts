import { type Mistake, type Place, mistake } from '../data/mistakes.ts'
import type { Source } from '../data/read-json.ts'
import type { Esco } from '../esco.ts'
import { type Language, type Text, languages } from '../languages.ts'
import { hasConcept } from '../vocabularies.ts'
import { reservedColumns } from './columns.ts'
import { type OtherData, type Programme, type Unit, isDegree, ownColumnsOf, unitsOf } from './schema.ts'

/** What a schema cannot say: that some parts agree with others, and that the codes exist. With `esco`, also the ones of ESCO. */
export function reviewProgramme(programme: Programme, source: Source, esco?: Esco): Mistake[] {
  const { at } = source
  const { learningOutcomes, fieldsOfStudy, teachingLanguages } = programme
  const units = unitsWithPointer(programme)
  const outcomes = learningOutcomes.map(({ code }) => code)
  const sum = addUp(unitsOf(programme).map((unit) => unit.ects))
  return [
    ...unknownConcepts('isced-f', fieldsOfStudy, '/fieldsOfStudy', at),
    ...unknownConcepts('language', teachingLanguages, '/teachingLanguages', at),
    ...repeatedCodes(learningOutcomes, (index) => at(`/learningOutcomes/${index}/code`)),
    ...repeatedCodes(
      units.map(({ unit }) => unit),
      (index) => at(`${units[index]!.pointer}/code`),
    ),
    ...units.flatMap(({ unit, pointer }) => [
      ...unknownOutcomes(unit, outcomes, `${pointer}/learningOutcomes`, at),
      ...reviewAssessment(unit, `${pointer}/assessment`, source),
      ...reviewOtherData(unit.otherData, pointer, codesOf(unit), source),
    ]),
    // A row of the grades says things of a part of the degree and also of the degree.
    ...reviewOtherData(programme.otherData, '', unitsOf(programme).flatMap(columnsOf), source),
    ...(isDegree(programme) && programme.ects !== sum
      ? [mistake('credits-sum', at('/ects'), { total: programme.ects, sum })]
      : []),
    ...missingTranslations(programme, at),
    ...(esco ? wrongEsco(programme, esco, at) : []),
  ]
}

const unitsWithPointer = ({
  microcredentials,
  finalProject,
}: Programme): { unit: Unit; pointer: string }[] => [
  ...microcredentials.map((unit, index) => ({ unit, pointer: `/microcredentials/${index}` })),
  ...(finalProject ? [{ unit: finalProject, pointer: '/finalProject' }] : []),
]

/** 0.1 + 0.2 is not 0.3. */
const addUp = (numbers: readonly number[]): number =>
  Math.round(numbers.reduce((sum, one) => sum + one, 0) * 1000) / 1000

const unknownConcepts = (
  list: 'isced-f' | 'language',
  values: readonly string[],
  pointer: string,
  at: Source['at'],
): Mistake[] =>
  values.flatMap((value, index) =>
    hasConcept(list, value) ? [] : [mistake('concept-unknown', at(`${pointer}/${index}`), { value, list })],
  )

function repeatedCodes(items: readonly { code: string }[], placeOf: (index: number) => Place): Mistake[] {
  const seen = new Set<string>()
  return items.flatMap(({ code }, index) => {
    if (seen.has(code)) return [mistake('code-repeated', placeOf(index), { value: code })]
    seen.add(code)
    return []
  })
}

const unknownOutcomes = (
  unit: Unit,
  codes: readonly string[],
  pointer: string,
  at: Source['at'],
): Mistake[] =>
  unit.learningOutcomes.flatMap((value, index) =>
    codes.includes(value) ? [] : [mistake('outcome-unknown', at(`${pointer}/${index}`), { value, codes })],
  )

function reviewAssessment({ assessment }: Unit, pointer: string, { at, nameOf }: Source): Mistake[] {
  const { parts, requirements = [], scale, minimum } = assessment
  const placeOf = (index: number): Place =>
    at(
      index < parts.length
        ? `${pointer}/parts/${index}/code`
        : `${pointer}/requirements/${index - parts.length}/code`,
    )
  const all = [...parts, ...requirements]
  const mistakes = [
    ...repeatedCodes(all, placeOf),
    ...all.flatMap(({ code }, index) =>
      reservedColumns.includes(code) ? [mistake('column-reserved', placeOf(index), { value: code })] : [],
    ),
  ]
  if (scale === 'pass-fail') {
    const weighed = parts.findIndex(({ weight }) => weight !== undefined)
    const unwanted = [
      ...(weighed >= 0 ? [`${pointer}/parts/${weighed}/weight`] : []),
      ...(minimum === undefined ? [] : [`${pointer}/minimum`]),
    ]
    const notWanted = unwanted.map((field) =>
      mistake('not-with-pass-fail', at(field), { name: nameOf(field) }),
    )
    return [...mistakes, ...notWanted]
  }
  const unweighed = parts.flatMap(({ code, weight }, index) =>
    weight === undefined
      ? [
          mistake('weight-missing', at(`${pointer}/parts/${index}`), {
            code,
            name: nameOf(`${pointer}/parts/${index}/weight`),
          }),
        ]
      : [],
  )
  const sum = parts.reduce((total, { weight = 0 }) => total + weight, 0)
  if (unweighed.length === 0 && sum !== 100)
    unweighed.push(mistake('weights-sum', at(`${pointer}/parts`), { sum }))
  return [...mistakes, ...unweighed]
}

const codesOf = ({ assessment: { parts, requirements = [] } }: Unit): string[] =>
  [...parts, ...requirements].map(({ code }) => code)
const columnsOf = (unit: Unit): string[] => [...codesOf(unit), ...ownColumnsOf(unit)]

function reviewOtherData(
  data: readonly OtherData[] = [],
  owner: string,
  taken: readonly string[],
  { at, nameOf }: Source,
): Mistake[] {
  const used = new Set(taken)
  return data.flatMap(({ label, text, column }, index) => {
    const pointer = `${owner}/otherData/${index}`
    const names = { text: nameOf(`${pointer}/text`), column: nameOf(`${pointer}/column`) }
    if (column === undefined) {
      if (text !== undefined) return []
      const [first = ''] = typeof label === 'string' ? [label] : Object.values(label)
      return [mistake('other-data-empty', at(pointer), { label: first, ...names })]
    }
    if (text !== undefined) return [mistake('other-data-twice', at(pointer), names)]
    const place = at(`${pointer}/column`)
    if (reservedColumns.includes(column)) return [mistake('column-reserved', place, { value: column })]
    if (used.has(column)) return [mistake('code-repeated', place, { value: column })]
    used.add(column)
    return []
  })
}

// ---- ESCO -----------------------------------------------------------------------------------------------------------

/** The address is copied by hand, and its name is what shows that it is the one of another thing. */
const wrongEsco = (programme: Programme, esco: Esco, at: Source['at']): Mistake[] =>
  conceptsOf(programme).flatMap(({ uri, label, pointer }) => {
    const { version } = esco
    const names = esco.namesOf(uri)
    if (!names) return [mistake('esco-unknown', at(`${pointer}/uri`), { value: uri, version })]
    const written =
      typeof label === 'string'
        ? [{ language: programme.language, value: label, place: `${pointer}/label` }]
        : languages.map((one) => ({ language: one, value: label[one], place: `${pointer}/label/${one}` }))
    return written.flatMap(({ language, value, place }) => {
      const name = names[language]
      return value === undefined || name === undefined || isSameName(name, value)
        ? []
        : [mistake('esco-name-wrong', at(place), { value, name, version, language })]
    })
  })

const conceptsOf = ({ occupations = [], learningOutcomes }: Programme) => [
  ...occupations.map((one, index) => ({ ...one, pointer: `/occupations/${index}` })),
  ...learningOutcomes.flatMap(({ esco = [] }, outcome) =>
    esco.map((one, index) => ({ ...one, pointer: `/learningOutcomes/${outcome}/esco/${index}` })),
  ),
]

/** Some names of ESCO have two spaces in a row, and nobody would see why they are different. */
const isSameName = (one: string, other: string): boolean => simplified(one) === simplified(other)
const simplified = (name: string): string => name.replaceAll(/\s+/g, ' ').trim().toLowerCase()

// ---- the languages --------------------------------------------------------------------------------------------------

/** The language of the plain texts, and the ones to which something is translated. */
export function languagesOf(programme: Programme): Language[] {
  const used = new Set<Language>([programme.language])
  for (const { text } of textsOf(programme))
    if (typeof text !== 'string') for (const one of languages) if (text[one]) used.add(one)
  // The main one, first.
  return [programme.language, ...languages.filter((one) => used.has(one) && one !== programme.language)]
}

function missingTranslations(programme: Programme, at: Source['at']): Mistake[] {
  const wanted = languagesOf(programme)
  return textsOf(programme).flatMap(({ text, pointer }) =>
    wanted
      .filter((language) =>
        typeof text === 'string' ? language !== programme.language : text[language] === undefined,
      )
      .map((language) => mistake('translation-missing', at(pointer), { language })),
  )
}

const TEXTS = 'kind title description graduateProfile organiser entryRequirements text label'.split(' ')

/** All the texts that can be translated, wherever they are. */
function textsOf(value: unknown, pointer = ''): { text: Text; pointer: string }[] {
  if (Array.isArray(value)) return value.flatMap((item, index) => textsOf(item, `${pointer}/${index}`))
  if (typeof value !== 'object' || value === null) return []
  return Object.entries(value).flatMap(([name, inside]: [string, unknown]) => {
    const place = `${pointer}/${name}`
    // The kind of a learning outcome is not a text.
    const isText = TEXTS.includes(name) && !(name === 'kind' && pointer.startsWith('/learningOutcomes'))
    return isText ? [{ text: inside as Text, pointer: place }] : textsOf(inside, place)
  })
}
