import { describe, expect, test } from 'vitest'
import { validateCredential } from '../src/elm/validate.ts'
import type { Institution } from '../src/institution.ts'
import {
  type BuiltCredential,
  type UnitAchievement,
  buildCredentials,
} from '../src/issue/build-credential.ts'
import { duration, stableId, startOf } from '../src/issue/elm.ts'
import { withPictures } from '../src/issue/pictures.ts'
import { concept } from '../src/vocabularies.ts'
import { readGrades } from '../src/programme/read-grades.ts'
import { readProgramme } from '../src/programme/read-programme.ts'
import {
  gradesText,
  programmeText,
  programmeWith,
  standaloneGradesText,
  standaloneText,
} from './programme-support.ts'

const university: Institution = {
  name: { es: 'Universidad de Ejemplo', en: 'Example University' },
  taxId: 'Q0000000J',
  country: 'ES',
  address: 'Plaza Mayor, 1, 28000 Madrid',
  website: 'https://example.org',
  quality: { name: 'Sistema de garantía de calidad', website: 'https://example.org/calidad' },
}
const now = new Date('2026-07-05T10:00:00.123Z')
const example = readProgramme(programmeText)

const issue = (records = readGrades(gradesText, example), programme = example, institution = university) =>
  records.map((record) => buildCredentials(record, { institution, programme, now }))

/** The European model asks for a picture. Here it does not matter which one. */
const validate = ({ credential }: BuiltCredential) =>
  validateCredential(
    withPictures(credential, [{ language: concept('language', 'es'), pages: [Buffer.from('a picture')] }]),
  )

const achievementOf = ({ credential }: BuiltCredential) => credential.credentialSubject.hasClaim
const partsOf = (built: BuiltCredential): readonly UnitAchievement[] => {
  const achievement = achievementOf(built)
  return 'hasPart' in achievement ? achievement.hasPart : []
}

test('One for each microcredential that is passed, and one for the programme', () => {
  const codes = issue().map((credentials) => credentials.map(({ code }) => code))
  // The final project does not have its own, and the one that failed something does not get it.
  expect(codes).toEqual([['COM-1'], ['COM-1', 'COM-2', 'COM-3', 'COM'], ['COM-3']])
})

describe('The European rules', () => {
  test('All the ones of the example follow them', async () => {
    for (const built of issue().flat())
      expect(await validate(built), built.code).toEqual({ valid: true, problems: [] })
  })

  test('Also without anything that is optional', async () => {
    const text = programmeWith((programme) => {
      const optional = ['description', 'graduateProfile', 'organiser', 'website', 'occupations'] as const
      for (const name of [...optional, 'finalProject', 'entryMustBeProven', 'otherData'] as const)
        delete programme[name]
      for (const outcome of programme.learningOutcomes) delete outcome.esco
      for (const unit of programme.microcredentials) {
        for (const name of ['weeks', 'start', 'standalone', 'subjects', 'otherData'] as const)
          delete unit[name]
        delete unit.assessment.description
        delete unit.assessment.requirements
      }
      programme.ects = 9
    })
    const minimal = readProgramme(text)
    const { quality: _, ...rest } = university
    const grades = [
      'id;givenName;familyName;unit;SE 1;SE 2;date',
      '1;Inés;Muestra;COM-1;5;5;2025-12-04',
      '1;Inés;Muestra;COM-2;5;5;2026-02-12',
      '1;Inés;Muestra;COM-3;APTO;;2026-04-09',
    ].join('\n')
    const [credentials] = issue(readGrades(grades, minimal), minimal, {
      ...rest,
      name: 'Universidad de Ejemplo',
    })
    expect(credentials).toHaveLength(4)
    for (const built of credentials!) expect(await validate(built)).toEqual({ valid: true, problems: [] })
  })
})

describe('A microcredential that is not part of any degree', () => {
  const standalone = readProgramme(standaloneText)
  const records = readGrades(standaloneGradesText, standalone)
  const credentials = issue(records, standalone)
  const [built] = credentials.flat() as [BuiltCredential]

  test('One for who has passed it, and nothing else', async () => {
    expect(records.map(({ award }) => award)).toEqual([undefined, undefined])
    expect(credentials.map((own) => own.map(({ code }) => code))).toEqual([['DATOS'], []])
    expect(await validate(built)).toEqual({ valid: true, problems: [] })
  })

  test('It says that it is independent', () => {
    const { specifiedBy } = achievementOf(built) as UnitAchievement
    expect(specifiedBy).not.toHaveProperty('isPartOf')
    const notes = specifiedBy.additionalNote.map(({ noteLiteral }) => noteLiteral)
    expect(notes).toEqual([
      {
        es: 'Es independiente: no es parte de ningún título.',
        en: 'It is independent: it is not part of any programme.',
      },
      { es: 'Lo organiza: Biblioteca Universitaria.', en: 'Organised by: University Library.' },
    ])
    expect(JSON.stringify(built.credential)).not.toContain('undefined')
  })

  test('It is not the same one as the one of a degree with the same code', () => {
    const text = programmeWith((programme) => {
      programme.microcredentials[0]!.code = 'DATOS'
    })
    const degree = readProgramme(text)
    const inDegree = issue(readGrades(gradesText.replaceAll('COM-1', 'DATOS'), degree), degree).flat()[0]!
    const idOf = (one: BuiltCredential) => (achievementOf(one) as UnitAchievement).specifiedBy.id
    expect(inDegree.code).toBe('DATOS')
    expect(idOf(inDegree)).not.toBe(idOf(built))
  })
})

test('The issuer has the identifiers with which the seal is compared', () => {
  const { issuer } = issue()[0]![0]!.credential
  expect(issuer.registration.notation).toBe('Q0000000J')
  expect(issuer.eIDASIdentifier.notation).toBe('VATES-Q0000000J')
})

describe('The links', () => {
  const [, [first, , , programme]] = issue() as [unknown, BuiltCredential[]]

  test('A microcredential says of which programme it is part', () => {
    const { specifiedBy } = achievementOf(first!) as UnitAchievement
    expect(specifiedBy.isPartOf?.id).toBe(achievementOf(programme!).specifiedBy.id)
  })

  test('The same achievement is the same one in both', () => {
    expect(partsOf(programme!).map(({ id }) => id)).toContain(achievementOf(first!).id)
  })

  test('Also when they are issued on different days, but not for another student', () => {
    const records = readGrades(gradesText, example)
    const later = buildCredentials(records[1]!, {
      institution: university,
      programme: example,
      now: new Date('2027-01-01'),
    })
    expect(achievementOf(later[0]!).id).toBe(achievementOf(first!).id)
    expect(achievementOf(issue()[0]![0]!).id).not.toBe(achievementOf(first!).id)
    expect(later[0]!.credential.id).not.toBe(first!.credential.id)
  })

  test('The credential of the programme has all its parts, also the final project', () => {
    expect(partsOf(programme!).map(({ specifiedBy }) => specifiedBy.altLabel.es)).toEqual(
      [...example.microcredentials, example.finalProject!].map(({ title }) => (title as { es: string }).es),
    )
  })
})

describe('The languages', () => {
  const { credential } = issue()[0]![0]!
  const achievement = credential.credentialSubject.hasClaim as UnitAchievement

  test('The mark, as it is written in each one', () => {
    expect(achievement.provenBy.grade.noteLiteral).toEqual({ es: '8,5 / 10', en: '8.5 / 10' })
    const [passed] = issue()[2]!
    expect((achievementOf(passed!) as UnitAchievement).provenBy.grade.noteLiteral).toEqual({
      es: 'Apto',
      en: 'Pass',
    })
  })

  test('Every text is in both, except the names of the student and of what is not translated', () => {
    const alone: string[] = []
    const look = (value: unknown, name: string): void => {
      if (typeof value !== 'object' || value === null) return
      if ('es' in value !== 'en' in value) alone.push(name)
      for (const [inside, one] of Object.entries(value)) look(one, inside)
    }
    look(credential, '')
    expect([...new Set(alone)].toSorted()).toEqual(['familyName', 'fullName', 'givenName'])
  })

  test('In only one, that is the main one', () => {
    const text = programmeText
      .replaceAll(/"es": ("[^"]*"),\s*"en": "[^"]*"/g, '"en": $1')
      .replace('"language": "es"', '"language": "en"')
    const programme = readProgramme(text)
    const [[built]] = issue(readGrades(gradesText, programme), programme) as [[BuiltCredential]]
    const { displayParameter, credentialSubject } = built.credential
    expect(displayParameter.primaryLanguage.id).toMatch(/\/ENG$/)
    expect(displayParameter.language).toHaveLength(1)
    expect(credentialSubject.fullName).toEqual({ en: 'Marcos Ejemplo Ejemplo' })
  })
})

describe('The dates', () => {
  test.each([
    ['2027-07-01', 'Europe/Madrid', '2027-07-01T00:00:00+02:00'],
    ['2026-12-04', 'Europe/Madrid', '2026-12-04T00:00:00+01:00'],
    ['2026-12-04', 'Atlantic/Canary', '2026-12-04T00:00:00+00:00'],
    // The two days on which the time changes, that happens after midnight.
    ['2027-03-28', 'Europe/Madrid', '2027-03-28T00:00:00+01:00'],
    ['2027-10-31', 'Europe/Madrid', '2027-10-31T00:00:00+02:00'],
    ['2027-04-01', 'America/New_York', '2027-04-01T00:00:00-04:00'],
  ])('%s in %s', (day, timeZone, expected) => {
    expect(startOf(day, timeZone)).toBe(expected)
  })

  test('It is valid from the day of the minutes', () => {
    const credentials = issue()[1]!.map(({ credential }) => credential)
    expect(credentials.map(({ validFrom }) => validFrom.slice(0, 10))).toEqual([
      '2025-12-04',
      '2026-02-12',
      '2026-04-09',
      '2026-07-01',
    ])
    expect(credentials[0]!.issued).toBe('2026-07-05T10:00:00Z')
  })
})

test('The hours, also with half ones', () => {
  expect([75, 37.5, 0.25].map(duration)).toEqual(['PT75H', 'PT37H30M', 'PT0H15M'])
})

test('An identifier of the same thing is a UUID that does not change', () => {
  expect(stableId('Q0000000J', 'COM', '1')).toBe(stableId('Q0000000J', 'COM', '1'))
  // Where one part ends and the next one starts also counts.
  expect(stableId('Q0000000J', 'CO', 'M1')).not.toBe(stableId('Q0000000J', 'COM', '1'))
  expect(stableId('x')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
})
