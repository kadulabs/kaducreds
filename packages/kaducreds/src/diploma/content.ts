import type { Institution } from '../institution.ts'
import type { Achievement, PlainCredential, UnitAchievement } from '../issue/build-credential.ts'
import type { LangString } from '../issue/elm.ts'
import { words } from '../issue/words.ts'
import type { Language } from '../languages.ts'
import type { Concept } from '../vocabularies.ts'
import type { DiplomaContent, Fact, Section } from './diploma.ts'
import { findIn, notesIn } from './find.ts'
import { diplomaWords } from './words.ts'

/** The one of Kadu Forms, for a university that does not say its own. */
export const USUAL_COLOUR = '#2b50ec'
/** What fits well in a column of facts. */
export const SHORT = 70

/**
 * What the diploma of a credential says, in one of its languages. Everything comes from the credential, so the picture cannot
 * say something else.
 */
export function contentOf(
  credential: PlainCredential,
  language: Language,
  { color = USUAL_COLOUR, secondaryColor = color, logo }: Institution,
): DiplomaContent {
  const { issuer, credentialSubject } = credential
  const achievement: Achievement = credentialSubject.hasClaim
  const { specifiedBy } = achievement
  const own = diplomaWords[language]
  const read = (text: LangString): string => text[language] ?? Object.values(text)[0] ?? ''
  const name = read(issuer.legalName)
  const isUnit = 'provenBy' in achievement
  return {
    language,
    institution: { name, color, secondaryColor, ...(logo && { logo }) },
    scope: isUnit ? 'unit' : 'programme',
    kind: 'category' in specifiedBy && specifiedBy.category ? read(specifiedBy.category) : '',
    title: read(isUnit ? achievement.specifiedBy.altLabel : specifiedBy.title),
    certifies: own.certifies,
    student: read(credentialSubject.fullName),
    hasPassed: own.hasPassed,
    facts: mainFacts(achievement, language, read),
    notice: own.notice(name),
    pageOf: own.pageOf,
    sections: [
      ...aboutSections(credential, language, read),
      ...('hasPart' in achievement ? [unitsSection(achievement.hasPart, language, read)] : []),
      outcomesSection(achievement, language, read),
      ...(isUnit ? assessmentSections(achievement, language, read) : []),
      issuerSection(credential, language, read),
    ],
    notes: notesIn(credential, language),
    find: (path) => findIn(credential, path, language),
  }
}

type Read = (text: LangString) => string

/** `2026-12-04T00:00:00+01:00` */
const dayOf = (moment: string): string => moment.slice(0, 10)
/** `PT37H30M` */
function hoursOf(duration: string, language: Language): string {
  const [, hours = '0', minutes = '0'] = /^PT(\d+)H(?:(\d+)M)?$/.exec(duration) ?? []
  return words[language].number(Number(hours) + Number(minutes) / 60)
}
const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

function mainFacts(achievement: Achievement, language: Language, read: Read): Fact[] {
  const { facts, hours } = diplomaWords[language]
  const { creditReceived, specifiedBy, awardedBy } = achievement
  return [
    {
      name: 'credits',
      label: facts.credits,
      value: `${words[language].number(Number(creditReceived.point))} ECTS`,
    },
    { name: 'work', label: facts.work, value: hours(hoursOf(specifiedBy.volumeOfLearning, language)) },
    ...('provenBy' in achievement
      ? [{ name: 'grade' as const, label: facts.grade, value: read(achievement.provenBy.grade.noteLiteral) }]
      : []),
    { name: 'level', label: facts.level, value: read(specifiedBy.educationLevel.prefLabel) },
    { name: 'date', label: facts.date, value: words[language].date(dayOf(awardedBy.awardingDate)) },
  ]
}

function aboutSections(credential: PlainCredential, language: Language, read: Read): Section[] {
  const { credentialSubject } = credential
  const { sections, facts, headings, period } = diplomaWords[language]
  const achievement: Achievement = credentialSubject.hasClaim
  const { specifiedBy } = achievement
  const nameOf = ({ prefLabel }: Concept): string => capitalize(read(prefLabel))
  const list = (concepts: readonly Concept[]): string => concepts.map(nameOf).join(', ')
  const day = (moment: string): string => words[language].date(dayOf(moment))
  const activity = 'influencedBy' in achievement ? achievement.influencedBy : undefined
  const summary = 'learningOutcomeSummary' in specifiedBy ? specifiedBy.learningOutcomeSummary : undefined
  const subjects = activity?.specifiedBy.description
  const notes = (specifiedBy.additionalNote ?? []).filter(({ subject }) => !subject)
  const labelled = notesIn(credential, language)
  const details: Section = {
    type: 'facts',
    title: sections.details,
    facts: [
      { label: facts.mode, value: nameOf(specifiedBy.mode) },
      { label: facts.languages, value: list(specifiedBy.language) },
      { label: facts.setting, value: nameOf(specifiedBy.learningSetting) },
      { label: facts.fields, value: list(specifiedBy.thematicArea) },
      ...(activity
        ? [
            {
              label: facts.period,
              value: period(day(activity.temporal.startDate), day(activity.temporal.endDate)),
            },
          ]
        : []),
      { label: facts.student, value: credentialSubject.identifier.notation },
      ...labelled.filter(({ value }) => value.length <= SHORT).map(({ label, value }) => ({ label, value })),
    ],
  }
  const about: Section = {
    type: 'texts',
    title: sections.about,
    texts: [
      ...(specifiedBy.description
        ? [{ heading: headings.description, text: read(specifiedBy.description) }]
        : []),
      // In a microcredential it is its description again.
      ...(summary && !activity ? [{ heading: headings.profile, text: read(summary.noteLiteral) }] : []),
      ...(subjects ? [{ heading: headings.subjects, text: read(subjects) }] : []),
      { heading: headings.entry, text: read(specifiedBy.entryRequirement.noteLiteral) },
      ...labelled
        .filter(({ value }) => value.length > SHORT)
        .map(({ label, value }) => ({ heading: label, text: value })),
      ...(notes.length > 0
        ? [{ heading: headings.notes, text: notes.map((note) => read(note.noteLiteral)).join(' ') }]
        : []),
    ],
  }
  return [about, details]
}

function unitsSection(units: readonly UnitAchievement[], language: Language, read: Read): Section {
  const own = diplomaWords[language]
  return {
    type: 'units',
    title: own.sections.units,
    columns: own.units,
    units: units.map(({ specifiedBy, creditReceived, awardedBy, provenBy }) => ({
      code: specifiedBy.identifier.notation,
      title: read(specifiedBy.altLabel),
      credits: words[language].number(Number(creditReceived.point)),
      date: words[language].date(dayOf(awardedBy.awardingDate)),
      grade: read(provenBy.grade.noteLiteral),
    })),
  }
}

const outcomesSection = ({ specifiedBy }: Achievement, language: Language, read: Read): Section => ({
  type: 'outcomes',
  title: diplomaWords[language].sections.outcomes,
  skillsLabel: diplomaWords[language].skills,
  outcomes: specifiedBy.learningOutcome.map((outcome) => ({
    code: outcome.identifier.notation,
    kind: capitalize(read(outcome.dcType.prefLabel)),
    text: read(outcome.title),
    skills: (outcome.relatedESCOSkill ?? []).map(({ prefLabel }) => read(prefLabel)),
  })),
})

function assessmentSections({ provenBy }: UnitAchievement, language: Language, read: Read): Section[] {
  const { sections, headings, assessment } = diplomaWords[language]
  const { specifiedBy } = provenBy
  const how: Section = {
    type: 'texts',
    title: sections.assessment,
    texts: [
      ...(specifiedBy.description
        ? [{ heading: headings.assessed, text: read(specifiedBy.description) }]
        : []),
      { heading: headings.scale, text: read(specifiedBy.gradingScheme.description) },
      { heading: headings.supervision, text: `${read(provenBy.idVerification.prefLabel)}.` },
    ],
  }
  const grades: Section = {
    type: 'assessment',
    title: sections.grades,
    columns: { part: assessment.part, weight: assessment.weight, grade: assessment.grade },
    parts: provenBy.hasPart.map(({ title, grade }, index) => {
      const scheme = specifiedBy.hasPart[index]?.gradingScheme
      return {
        text: read(title),
        ...(scheme && { weight: read(scheme.title) }),
        grade: read(grade.noteLiteral),
      }
    }),
    total: { label: assessment.total, grade: read(provenBy.grade.noteLiteral) },
  }
  return [how, grades]
}

function issuerSection({ issuer }: PlainCredential, language: Language, read: Read): Section {
  const { sections, facts } = diplomaWords[language]
  const { accreditation } = issuer
  return {
    type: 'facts',
    title: sections.issuer,
    facts: [
      { label: facts.issuer, value: read(issuer.legalName) },
      { label: facts.taxId, value: issuer.registration.notation },
      { label: facts.address, value: read(issuer.location.address.fullAddress.noteLiteral) },
      { label: facts.website, value: issuer.homepage.contentURL },
      ...(accreditation
        ? [
            {
              label: facts.quality,
              value: `${read(accreditation.title)}: ${accreditation.homepage.contentURL}`,
            },
          ]
        : []),
    ],
  }
}
