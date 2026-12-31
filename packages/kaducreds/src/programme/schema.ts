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
})

const programmeFields = {
  $schema: Type.Optional(Type.String()),
  language: Type.Enum([...languages]),
  code: Code,
  kind: TextSchema,
  title: TextSchema,
  description: Type.Optional(TextSchema),
  graduateProfile: Type.Optional(TextSchema),
  organiser: Type.Optional(TextSchema),
  website: Type.Optional(Web),
  ects: Amount,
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
}
export const ProgrammeSchema = object('programme', programmeFields, {
  description: 'los datos de un título, entre llaves',
})

/** A degree of a university, and the microcredentials that make it up. */
export type Programme = Static<typeof ProgrammeSchema>
/** A microcredential, or the final project. */
export type Unit = Static<typeof UnitSchema>
export type LearningOutcome = Static<typeof LearningOutcomeSchema>
export type Assessment = Static<typeof AssessmentSchema>

/** All that has to be passed to get the programme. */
export const unitsOf = ({ microcredentials, finalProject }: Programme): Unit[] =>
  finalProject ? [...microcredentials, finalProject] : microcredentials

export const DEFAULT_MINIMUM = 5
