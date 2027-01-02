import { randomUUID } from 'node:crypto'
import { contextUrls } from '../elm/validate.ts'
import type { Institution } from '../institution.ts'
import type { Language } from '../languages.ts'
import type { Student } from '../programme/read-grades.ts'
import type { StudentRecord, UnitResult } from '../programme/results.ts'
import { languagesOf } from '../programme/review-programme.ts'
import {
  DEFAULT_MINIMUM,
  type Degree,
  type Programme,
  type Unit,
  isDegree,
  unitsOf,
} from '../programme/schema.ts'
import { concept } from '../vocabularies.ts'
import {
  type LangString,
  type Note,
  type Writer,
  credits,
  duration,
  escoSkill,
  node,
  stableId,
  startOf,
  webPage,
  writerIn,
} from './elm.ts'
import { words } from './words.ts'

// From the data of a programme and the grades of a student to a credential in the European Learning Model:
//
//   EuropeanDigitalCredential
//   ├─ issuer: Organisation                            the university
//   ├─ displayParameter                                the title and the pictures
//   └─ credentialSubject: Person                       the student
//      └─ hasClaim: LearningAchievement                what they have achieved
//         ├─ specifiedBy: …Specification               what it is, the same for everybody
//         ├─ provenBy: LearningAssessment              the grades
//         ├─ influencedBy: LearningActivity            when, and how much work
//         ├─ awardedBy: AwardingProcess                who decided it, and which day
//         └─ hasPart: LearningAchievement              in a programme, each of its parts

export interface IssueContext {
  institution: Institution
  programme: Programme
  /** When they are issued. */
  now: Date
}

interface Builder extends IssueContext, Writer {
  organisation: ReturnType<typeof buildOrganisation>
  /** The start of a day where the university is. */
  start(day: string): string
}

function builderOf(context: IssueContext): Builder {
  const writer = writerIn(languagesOf(context.programme))
  const { timeZone = 'Europe/Madrid' } = context.institution
  return {
    ...context,
    ...writer,
    organisation: buildOrganisation(context.institution, writer),
    start: (day) => startOf(day, timeZone),
  }
}

// ---- the university -------------------------------------------------------------------------------------------------

function buildOrganisation(institution: Institution, { text, note }: Writer) {
  const { name, taxId, country, address, website, quality } = institution
  const location = node('Location', {
    address: node('Address', { countryCode: concept('country', country), fullAddress: note(address) }),
  })
  const identifier = (notation: string) =>
    node('LegalIdentifier', { notation, spatial: concept('country', country) }, notation)
  const legal = { legalName: text(name), location }
  return node(
    'Organisation',
    {
      ...legal,
      registration: identifier(taxId),
      // As it is in the certificate of a seal (ETSI EN 319 412-1).
      eIDASIdentifier: identifier(`VAT${country}-${taxId}`),
      homepage: webPage(website),
      ...(quality && {
        accreditation: node('Accreditation', {
          dcType: concept('accreditation', 'internal-quality'),
          title: text(quality.name),
          accreditingAgent: node('Organisation', legal, taxId),
          homepage: webPage(quality.website),
        }),
      }),
    },
    taxId,
  )
}

// ---- what is the same for all the students --------------------------------------------------------------------------

const titleIn = (language: Language, unit: Unit, { programme, read }: Builder): string => {
  const title = read(unit.title, language)
  return unit === programme.finalProject ? title : words[language].microcredentialIn(title)
}

/** What the programme and its parts have in common. */
const commonSpecification = ({ programme, note }: Builder) => ({
  educationLevel: concept('eqf', String(programme.eqfLevel)),
  thematicArea: programme.fieldsOfStudy.map((code) => concept('isced-f', code)),
  language: programme.teachingLanguages.map((code) => concept('language', code)),
  mode: concept('learning-assessment', programme.mode),
  learningSetting: concept('learning-setting', programme.learningSetting),
  entryRequirement: note(programme.entryRequirements),
  ...(programme.website && { homepage: webPage(programme.website) }),
})

const specifyOutcomes = (codes: readonly string[], { programme, text }: Builder) =>
  programme.learningOutcomes
    .filter(({ code }) => codes.includes(code))
    .map(({ code, kind, text: description, esco = [] }) =>
      node('LearningOutcome', {
        title: text(description),
        identifier: node('Identifier', { notation: code }),
        // In the European vocabulary a skill and a competence are the same.
        dcType: concept('skill-type', kind === 'knowledge' ? 'knowledge' : 'skill'),
        ...(esco.length > 0 && {
          relatedESCOSkill: esco.map(({ uri, label }) => escoSkill(uri, text(label))),
        }),
      }),
    )

function specifyAssessment(unit: Unit, builder: Builder) {
  const { text, read } = builder
  const { scale, minimum = DEFAULT_MINIMUM, description, parts, requirements = [] } = unit.assessment
  const about = (language: Language): string =>
    [
      description && read(description, language),
      requirements.length > 0 &&
        words[language].requirements(requirements.map(({ title }) => read(title, language))),
    ]
      .filter(Boolean)
      .join(' ')
  return node('LearningAssessmentSpecification', {
    title: text((language) => words[language].assessmentOf(titleIn(language, unit, builder))),
    ...((description || requirements.length > 0) && { description: text(about) }),
    gradingScheme: node('GradingScheme', {
      title: text((language) => words[language].scale[scale]),
      description: text((language) =>
        scale === '0-10' ? words[language].scaleFrom(minimum) : words[language].scalePassFail,
      ),
    }),
    hasPart: parts.map(({ title, weight }) =>
      node('LearningAssessmentSpecification', {
        title: text(title),
        ...(weight !== undefined && {
          gradingScheme: node('GradingScheme', {
            title: text((language) => words[language].weight(weight)),
            description: text((language) => words[language].weightOf(weight)),
          }),
        }),
      }),
    ),
  })
}

/** Of what is the same for everybody: the university, the degree if there is one, and the microcredential. */
const codesOf = ({ institution, programme }: Builder, ...codes: string[]): string[] => [
  institution.taxId,
  ...(isDegree(programme) ? [programme.code] : []),
  ...codes,
]

/** Enough to say which one it is, without repeating it whole. */
const citeDegree = (degree: Degree, builder: Builder) =>
  node('LearningAchievementSpecification', { title: builder.text(degree.title) }, codesOf(builder).join(':'))
const citeUnit = (unit: Unit, builder: Builder) =>
  node(
    'LearningAchievementSpecification',
    { title: builder.text((language) => titleIn(language, unit, builder)) },
    codesOf(builder, unit.code).join(':'),
  )

function specifyUnit(unit: Unit, builder: Builder) {
  const { programme, text, note, read } = builder
  // What the Recommendation of the Council on micro-credentials asks for: if it is independent, and with what it adds up.
  const standing = (language: Language): string => {
    const { independent, standalone, partOf } = words[language]
    if (!isDegree(programme)) return independent
    return (unit.standalone ? standalone : partOf)(read(programme.title, language), programme.ects)
  }
  return {
    ...citeUnit(unit, builder),
    identifier: node('Identifier', { notation: unit.code }),
    altLabel: text(unit.title),
    ...(unit !== programme.finalProject && {
      category: text((language) => words[language].microcredential),
    }),
    description: text(unit.description),
    ...commonSpecification(builder),
    creditPoint: credits(unit.ects),
    volumeOfLearning: duration(unit.hours),
    // The type of this field does not admit weeks.
    ...(unit.weeks && { maximumDuration: `P${unit.weeks * 7}D` }),
    learningOutcome: specifyOutcomes(unit.learningOutcomes, builder),
    learningOutcomeSummary: note(unit.description),
    provenBy: specifyAssessment(unit, builder),
    additionalNote: [note(standing), ...aboutProgramme(builder), ...sameForAll(unit, builder)],
    ...(isDegree(programme) && { isPartOf: citeDegree(programme, builder) }),
  }
}

const aboutProgramme = ({ programme: { organiser, occupations = [] }, note, read }: Builder) => [
  ...(organiser ? [note((language) => words[language].organisedBy(read(organiser, language)))] : []),
  ...(occupations.length > 0
    ? [note((language) => words[language].occupations(occupations.map(({ label }) => read(label, language))))]
    : []),
]

// What the model has no place for goes in a note that says what it is about.
const sameForAll = ({ otherData = [] }: Programme | Unit, { text, note }: Builder): Note[] =>
  otherData.flatMap((one) => (one.text === undefined ? [] : [aboutIt(text(one.label), note(one.text))]))

/** As their name, what the grades say of a student is not translated. */
function onlyTheirs(
  { otherData = [] }: Programme | Unit,
  ownData: ReadonlyMap<string, string>,
  { languages: [main], text }: Builder,
) {
  const notes = otherData.flatMap(({ label, column = '' }) => {
    const said = ownData.get(column)
    return said === undefined ? [] : [aboutIt(text(label), node('Note', { noteLiteral: { [main!]: said } }))]
  })
  return notes.length > 0 ? { additionalNote: notes } : {}
}

const aboutIt = (prefLabel: LangString, note: Note): Note => ({
  ...note,
  subject: node('Concept', { prefLabel }),
})

function specifyDegree(degree: Degree, builder: Builder) {
  const { text, note } = builder
  const units = unitsOf(degree)
  const notes = [...aboutProgramme(builder), ...sameForAll(degree, builder)]
  return {
    ...citeDegree(degree, builder),
    identifier: node('Identifier', { notation: degree.code }),
    category: text(degree.kind),
    ...(degree.description && { description: text(degree.description) }),
    ...commonSpecification(builder),
    creditPoint: credits(degree.ects),
    volumeOfLearning: duration(units.reduce((sum, { hours }) => sum + hours, 0)),
    learningOutcome: specifyOutcomes(
      units.flatMap((unit) => unit.learningOutcomes),
      builder,
    ),
    ...(degree.graduateProfile && { learningOutcomeSummary: note(degree.graduateProfile) }),
    ...(notes.length > 0 && { additionalNote: notes }),
    hasPart: units.map((unit) => citeUnit(unit, builder)),
  }
}

// ---- what a student has achieved ------------------------------------------------------------------------------------

function achieveUnit({ unit, mark, marks, date, ownData }: UnitResult, student: Student, builder: Builder) {
  const { programme, organisation, text, note, start } = builder
  const { assessment } = unit
  const specification = specifyUnit(unit, builder)
  const awardedBy = award(date, builder)
  const supervision = `${assessment.supervised ? '' : 'un'}supervised-with${assessment.identityVerified ? '' : 'out'}-id`
  return node(
    'LearningAchievement',
    {
      title: specification.title,
      description: text((language) =>
        words[language].passed(titleIn(language, unit, builder), unit.ects, mark),
      ),
      awardedBy,
      specifiedBy: specification,
      ...onlyTheirs(unit, ownData, builder),
      creditReceived: credits(unit.ects),
      provenBy: node('LearningAssessment', {
        title: text((language) => words[language].finalMarkOf(titleIn(language, unit, builder))),
        grade: note((language) => words[language].finalMark(mark)),
        dateIssued: start(date),
        awardedBy,
        assessedBy: organisation,
        idVerification: concept('supervision-verification', supervision),
        specifiedBy: specification.provenBy,
        hasPart: assessment.parts.map(({ code, title }) =>
          node('LearningAssessment', {
            title: text(title),
            grade: note((language) => words[language].mark(marks.get(code)!)),
            awardedBy,
          }),
        ),
      }),
      influencedBy: node('LearningActivity', {
        title: text((language) => words[language].activities(titleIn(language, unit, builder))),
        awardedBy,
        workload: duration(unit.hours),
        temporal: node('PeriodOfTime', {
          startDate: start(unit.start ?? programme.start),
          endDate: start(date),
        }),
        specifiedBy: specifyActivity(unit, builder),
      }),
    },
    stableId(...codesOf(builder, unit.code, student.id)),
  )
}

function specifyActivity(unit: Unit, builder: Builder) {
  const { programme, text, read } = builder
  const { subjects = [] } = unit
  const list = (language: Language): string =>
    subjects
      .map(({ title, ects }) => {
        const name = read(title, language)
        return ects === undefined ? name : `${name} (${words[language].number(ects)} ECTS)`
      })
      .join('; ')
  return node('LearningActivitySpecification', {
    title: text((language) => titleIn(language, unit, builder)),
    ...(subjects.length > 0 && { description: text(list) }),
    mode: concept('learning-assessment', programme.mode),
    language: programme.teachingLanguages.map((code) => concept('language', code)),
    volumeOfLearning: duration(unit.hours),
  })
}

const award = (day: string, { organisation, start }: Builder) =>
  node('AwardingProcess', { awardingBody: organisation, awardingDate: start(day) })

function achieveDegree(
  degree: Degree,
  { results, student, ownData }: StudentRecord,
  date: string,
  builder: Builder,
) {
  const { text } = builder
  return node(
    'LearningAchievement',
    {
      title: text(degree.title),
      description: text((language) => words[language].passedAll(results.length, degree.ects)),
      awardedBy: award(date, builder),
      specifiedBy: specifyDegree(degree, builder),
      ...onlyTheirs(degree, ownData, builder),
      creditReceived: credits(degree.ects),
      hasPart: results.map((result) => achieveUnit(result, student, builder)),
    },
    stableId(...codesOf(builder, student.id)),
  )
}

export type UnitAchievement = ReturnType<typeof achieveUnit>
export type Achievement = UnitAchievement | ReturnType<typeof achieveDegree>

// ---- the credential -------------------------------------------------------------------------------------------------

/** Which rules it follows, and that it is not of a special kind. */
export const genericKind = () => ({
  credentialSchema: {
    id: 'http://data.europa.eu/snb/model/ap/edc-generic-full',
    type: 'ShaclValidator2017',
  },
  credentialProfiles: concept('credential', 'generic'),
})
/** Without the thousandths, that the issuer of the Commission does not write. */
export const momentOf = (date: Date): string => date.toISOString().replace(/\.\d+Z$/, 'Z')
export const newId = (): string => `urn:credential:${randomUUID()}`

function buildCredential(achievement: Achievement, day: string, student: Student, builder: Builder) {
  const { institution, languages, now, organisation, text, read, start } = builder
  const [main] = languages as [Language]
  const issued = momentOf(now)
  const name = `${student.givenName} ${student.familyName}`
  /** The name of a person is not translated, and the model only admits it once. */
  const once = (value: string) => ({ [main]: value })
  return {
    '@context': [...contextUrls],
    id: newId(),
    type: ['VerifiableCredential', 'EuropeanDigitalCredential'],
    ...genericKind(),
    issuer: organisation,
    issued,
    issuanceDate: issued,
    validFrom: start(day),
    credentialSubject: node(
      'Person',
      {
        identifier: node('Identifier', {
          notation: student.id,
          schemeName: words[main].studentId(read(institution.name, main)),
        }),
        givenName: once(student.givenName),
        familyName: once(student.familyName),
        fullName: once(name),
        ...(student.email && {
          contactPoint: node('ContactPoint', {
            emailAddress: { id: `mailto:${student.email}`, type: 'Mailbox' },
          }),
        }),
        hasClaim: achievement,
      },
      stableId(institution.taxId, student.id),
    ),
    displayParameter: node('DisplayParameter', {
      title: achievement.title,
      description: text((language) =>
        words[language].certifies(read(institution.name, language), name, achievement.title[language]!),
      ),
      primaryLanguage: concept('language', main),
      language: languages.map((language) => concept('language', language)),
    }),
  }
}

/** A credential before drawing its diploma. Until then, the European model does not accept it. */
export type PlainCredential = ReturnType<typeof buildCredential>

export interface BuiltCredential {
  /** The code of the microcredential, or the one of the programme. */
  code: string
  credential: PlainCredential
}

/** All the credentials of a student: one for each microcredential that they have passed, and the one of the degree. */
export function buildCredentials(record: StudentRecord, context: IssueContext): BuiltCredential[] {
  const { student, results, award: degreeAward } = record
  const { programme } = context
  const units = results
    .filter(({ unit, passed }) => passed && unit !== programme.finalProject)
    .map((result) => {
      const builder = builderOf(context)
      const achievement = achieveUnit(result, student, builder)
      return {
        code: result.unit.code,
        credential: buildCredential(achievement, result.date, student, builder),
      }
    })
  if (!degreeAward?.awarded || !isDegree(programme)) return units
  const builder = builderOf(context)
  const { date } = degreeAward
  const achievement = achieveDegree(programme, record, date, builder)
  return [
    ...units,
    { code: programme.code, credential: buildCredential(achievement, date, student, builder) },
  ]
}
