import { type Static, Type } from 'typebox'
import { Amount, Code, Day, PlainText, TextSchema, Web, object } from '../data/fields.ts'
import { languages } from '../languages.ts'

// The file with the data of a programme. The types, what is checked and the schema that is published for the editors,
// `resources/programme.schema.json`, come from here.

const esco = (kind: 'skill' | 'occupation') =>
  object('esco', {
    uri: Type.String({ pattern: `^http://data\\.europa\\.eu/esco/${kind}/[0-9a-fA-F-]+$` }),
    label: TextSchema,
  })

const LearningOutcomeSchema = object('learningOutcome', {
  code: PlainText,
  kind: Type.Enum(['knowledge', 'skill', 'competence']),
  text: TextSchema,
  esco: Type.Optional(Type.Array(esco('skill'))),
})

const AssessmentSchema = object('assessment', {
  description: Type.Optional(TextSchema),
  scale: Type.Enum(['0-10', 'pass-fail']),
  minimum: Type.Optional(Type.Number({ minimum: 0, maximum: 10 })),
  supervised: Type.Boolean(),
  identityVerified: Type.Boolean(),
  parts: Type.Array(
    object('part', {
      code: PlainText,
      title: TextSchema,
      weight: Type.Optional(Type.Integer({ minimum: 1, maximum: 100 })),
    }),
    { minItems: 1 },
  ),
  requirements: Type.Optional(Type.Array(object('part', { code: PlainText, title: TextSchema }))),
})

/** What a university wants to say, and the model has no place for it. */
const OtherDataSchema = Type.Array(
  object('otherData', {
    label: TextSchema,
    text: Type.Optional(TextSchema),
    column: Type.Optional(PlainText),
  }),
)

const UnitSchema = object('unit', {
  code: Code,
  title: TextSchema,
  description: TextSchema,
  ects: Amount,
  hours: Amount,
  weeks: Type.Optional(Type.Integer({ minimum: 1 })),
  start: Type.Optional(Day),
  standalone: Type.Optional(Type.Boolean()),
  subjects: Type.Optional(Type.Array(object('subject', { title: TextSchema, ects: Type.Optional(Amount) }))),
  learningOutcomes: Type.Array(PlainText, { minItems: 1 }),
  assessment: AssessmentSchema,
  otherData: Type.Optional(OtherDataSchema),
})

const programmeFields = {
  $schema: Type.Optional(Type.String()),
  language: Type.Enum([...languages]),
  code: Type.Optional(Code),
  kind: Type.Optional(TextSchema),
  title: Type.Optional(TextSchema),
  description: Type.Optional(TextSchema),
  graduateProfile: Type.Optional(TextSchema),
  organiser: Type.Optional(TextSchema),
  website: Type.Optional(Web),
  ects: Type.Optional(Amount),
  eqfLevel: Type.Integer({ minimum: 1, maximum: 8 }),
  fieldsOfStudy: Type.Array(Type.String(), { minItems: 1 }),
  mode: Type.Enum(['in-person', 'online', 'hybrid']),
  learningSetting: Type.Enum(['formal', 'non-formal']),
  teachingLanguages: Type.Array(Type.String(), { minItems: 1 }),
  start: Day,
  entryRequirements: TextSchema,
  entryMustBeProven: Type.Optional(Type.Boolean()),
  occupations: Type.Optional(Type.Array(esco('occupation'))),
  learningOutcomes: Type.Array(LearningOutcomeSchema, { minItems: 1 }),
  microcredentials: Type.Array(UnitSchema, { minItems: 1 }),
  finalProject: Type.Optional(UnitSchema),
  otherData: Type.Optional(OtherDataSchema),
}
/** What a degree has to have. Without any of it, the microcredentials are not part of anything. */
const needed = ['code', 'kind', 'title', 'ects'] as const
/** What only makes sense in a degree: with any of it, the rest cannot be missing. */
const ofDegree = [
  ...needed,
  'description',
  'graduateProfile',
  'entryMustBeProven',
  'finalProject',
  'otherData',
] as const
export const ProgrammeSchema = object('programme', programmeFields, {
  description: 'los datos de un título, entre llaves',
  dependentRequired: Object.fromEntries(
    ofDegree.map((field) => [field, needed.filter((one) => one !== field)]),
  ),
})

/** A degree of a university and the microcredentials that make it up, or some microcredentials that are not of any degree. */
export type Programme = Static<typeof ProgrammeSchema>
export type Degree = Programme & Required<Pick<Programme, (typeof needed)[number]>>
export const isDegree = (programme: Programme): programme is Degree => programme.title !== undefined
/** A microcredential, or the final project. */
export type Unit = Static<typeof UnitSchema>
export type LearningOutcome = Static<typeof LearningOutcomeSchema>
export type Assessment = Static<typeof AssessmentSchema>
/** With its `text`, it is the same for everybody. With a `column`, it is what the grades say there of each student. */
export type OtherData = Static<typeof OtherDataSchema>[number]

/** All that has to be passed to get the programme. */
export const unitsOf = ({ microcredentials, finalProject }: Programme): Unit[] =>
  finalProject ? [...microcredentials, finalProject] : microcredentials

/** The columns of the grades with what is different for each student, of a degree or of a part of it. */
export const ownColumnsOf = ({ otherData = [] }: Pick<Unit, 'otherData'>): string[] =>
  otherData.flatMap(({ column }) => column ?? [])

export const DEFAULT_MINIMUM = 5
