import type { Language } from '../languages.ts'
import type { Mark } from '../programme/results.ts'

// What a credential says and is not in the data of the programme.

interface Words {
  /** Of a day such as `2026-12-04`. */
  date(day: string): string
  mark(mark: Mark): string
  number(value: number): string
  finalMark(mark: Mark): string

  microcredential: string
  microcredentialIn(title: string): string
  passed(title: string, ects: number, mark: Mark): string
  passedAll(units: number, ects: number): string
  certifies(organisation: string, student: string, title: string): string
  studentId(organisation: string): string

  standalone(programme: string, ects: number): string
  partOf(programme: string, ects: number): string
  independent: string
  organisedBy(organiser: string): string
  occupations(names: readonly string[]): string

  activities(title: string): string
  assessmentOf(title: string): string
  finalMarkOf(title: string): string
  scale: { '0-10': string; 'pass-fail': string }
  scaleFrom(minimum: number): string
  scalePassFail: string
  weight(weight: number): string
  weightOf(weight: number): string
  requirements(titles: readonly string[]): string
}

const DATE = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' } as const
const inWords = (locale: string) => (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, DATE)
/** The mark is in hundredths. One decimal, or two if they are needed. */
const inTenths = (locale: string) => (mark: number) =>
  (mark / 100).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 2 })

const es: Words = {
  date: inWords('es-ES'),
  number: (value) => value.toLocaleString('es-ES'),
  mark: (mark) =>
    typeof mark === 'number' ? inTenths('es-ES')(mark) : { pass: 'Apto', fail: 'No apto' }[mark],
  finalMark: (mark) => (typeof mark === 'number' ? `${es.mark(mark)} / 10` : es.mark(mark)),

  microcredential: 'Microcredencial universitaria',
  microcredentialIn: (title) => `Microcredencial universitaria en ${title}`,
  passed: (title, ects, mark) =>
    `Ha superado «${title}» (${es.number(ects)} ECTS) con la calificación: ${es.finalMark(mark)}.`,
  passedAll: (units, ects) => `Ha superado las ${units} partes del título (${es.number(ects)} ECTS).`,
  certifies: (organisation, student, title) =>
    `${organisation} certifica que ${student} ha obtenido: ${title}.`,
  studentId: (organisation) => `${organisation}: identificador de estudiante`,

  standalone: (programme, ects) =>
    `Se puede cursar y acreditar por separado. Con las demás partes, forma el título «${programme}» (${es.number(ects)} ECTS).`,
  partOf: (programme, ects) => `Es parte del título «${programme}» (${es.number(ects)} ECTS).`,
  independent: 'Es independiente: no es parte de ningún título.',
  organisedBy: (organiser) => `Lo organiza: ${organiser}.`,
  occupations: (names) => `Prepara para estas ocupaciones de ESCO: ${names.join('; ')}.`,

  activities: (title) => `Actividades de «${title}»`,
  assessmentOf: (title) => `Evaluación de «${title}»`,
  finalMarkOf: (title) => `Calificación final de «${title}»`,
  scale: { '0-10': 'De 0 a 10', 'pass-fail': 'Apto o no apto' },
  scaleFrom: (minimum) =>
    `Un número de 0 a 10, con un decimal. Se supera con un ${es.number(minimum)} o más.`,
  scalePassFail: 'Apto o no apto, sin nota.',
  weight: (weight) => `${weight} %`,
  weightOf: (weight) => `Cuenta el ${weight} % de la calificación final.`,
  requirements: (titles) => `Además, para superarla hace falta: ${titles.join('; ')}.`,
}

const en: Words = {
  date: inWords('en-GB'),
  number: (value) => value.toLocaleString('en-GB'),
  mark: (mark) => (typeof mark === 'number' ? inTenths('en-GB')(mark) : { pass: 'Pass', fail: 'Fail' }[mark]),
  finalMark: (mark) => (typeof mark === 'number' ? `${en.mark(mark)} / 10` : en.mark(mark)),

  microcredential: 'University micro-credential',
  microcredentialIn: (title) => `University Micro-credential in ${title}`,
  passed: (title, ects, mark) =>
    `Has passed “${title}” (${en.number(ects)} ECTS) with the grade: ${en.finalMark(mark)}.`,
  passedAll: (units, ects) => `Has passed the ${units} parts of the programme (${en.number(ects)} ECTS).`,
  certifies: (organisation, student, title) =>
    `${organisation} certifies that ${student} has obtained: ${title}.`,
  studentId: (organisation) => `${organisation}: student identifier`,

  standalone: (programme, ects) =>
    `It can be taken and certified separately. With the other parts, it makes up the programme “${programme}” (${en.number(ects)} ECTS).`,
  partOf: (programme, ects) => `It is part of the programme “${programme}” (${en.number(ects)} ECTS).`,
  independent: 'It is independent: it is not part of any programme.',
  organisedBy: (organiser) => `Organised by: ${organiser}.`,
  occupations: (names) => `It prepares for these ESCO occupations: ${names.join('; ')}.`,

  activities: (title) => `Activities of “${title}”`,
  assessmentOf: (title) => `Assessment of “${title}”`,
  finalMarkOf: (title) => `Final grade of “${title}”`,
  scale: { '0-10': 'From 0 to 10', 'pass-fail': 'Pass or fail' },
  scaleFrom: (minimum) =>
    `A number from 0 to 10, with one decimal place. The pass mark is ${en.number(minimum)}.`,
  scalePassFail: 'Pass or fail, without a mark.',
  weight: (weight) => `${weight}%`,
  weightOf: (weight) => `It counts for ${weight}% of the final grade.`,
  requirements: (titles) => `To pass it, this is also needed: ${titles.join('; ')}.`,
}

export const words: Record<Language, Words> = { es, en }
