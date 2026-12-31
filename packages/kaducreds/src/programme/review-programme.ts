import { type Mistake, type Place, mistake } from '../data/mistakes.ts'
import type { At } from '../data/read-json.ts'
import { type Language, type Text, languages } from '../languages.ts'
import { hasConcept } from '../vocabularies.ts'
import { reservedColumns } from './columns.ts'
import { type Programme, type Unit, unitsOf } from './schema.ts'

/** What a schema cannot say: that some parts agree with others, and that the codes exist. */
export function reviewProgramme(programme: Programme, at: At): Mistake[] {
  const { learningOutcomes, fieldsOfStudy, teachingLanguages, ects } = programme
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
      ...reviewAssessment(unit, `${pointer}/assessment`, at),
    ]),
    ...(sum === ects ? [] : [mistake('credits-sum', at('/ects'), { total: ects, sum })]),
    ...missingTranslations(programme, at),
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
  at: At,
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

const unknownOutcomes = (unit: Unit, codes: readonly string[], pointer: string, at: At): Mistake[] =>
  unit.learningOutcomes.flatMap((value, index) =>
    codes.includes(value) ? [] : [mistake('outcome-unknown', at(`${pointer}/${index}`), { value, codes })],
  )

function reviewAssessment({ assessment }: Unit, pointer: string, at: At): Mistake[] {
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
    if (weighed >= 0)
      mistakes.push(
        mistake('not-with-pass-fail', at(`${pointer}/parts/${weighed}/weight`), { name: 'weight' }),
      )
    if (minimum !== undefined)
      mistakes.push(mistake('not-with-pass-fail', at(`${pointer}/minimum`), { name: 'minimum' }))
    return mistakes
  }
  const unweighed = parts.flatMap(({ code, weight }, index) =>
    weight === undefined ? [mistake('weight-missing', at(`${pointer}/parts/${index}`), { code })] : [],
  )
  const sum = parts.reduce((total, { weight = 0 }) => total + weight, 0)
  if (unweighed.length === 0 && sum !== 100)
    unweighed.push(mistake('weights-sum', at(`${pointer}/parts`), { sum }))
  return [...mistakes, ...unweighed]
}

// ---- the languages --------------------------------------------------------------------------------------------------

/** The language of the plain texts, and the ones to which something is translated. */
export function languagesOf(programme: Programme): Language[] {
  const used = new Set<Language>([programme.language])
  for (const { text } of textsOf(programme))
    if (typeof text !== 'string') for (const one of languages) if (text[one]) used.add(one)
  // The main one, first.
  return [programme.language, ...languages.filter((one) => used.has(one) && one !== programme.language)]
}

function missingTranslations(programme: Programme, at: At): Mistake[] {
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
