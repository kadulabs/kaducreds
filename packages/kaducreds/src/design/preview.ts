import type { Mistake } from '../data/mistakes.ts'
import { contentOf } from '../diploma/content.ts'
import type { DiplomaContent } from '../diploma/diploma.ts'
import { PREVIEW, designOf, drawPdf } from '../diploma/render.ts'
import { type Credential, readCredential } from '../elm/credential.ts'
import type { Institution } from '../institution.ts'
import { buildCredentials } from '../issue/build-credential.ts'
import { startOf } from '../issue/elm.ts'
import { contentsFor } from '../prepare.ts'
import type { Student } from '../programme/read-grades.ts'
import { type Mark, recordsOf } from '../programme/results.ts'
import { languagesOf } from '../programme/review-programme.ts'
import { type Programme, unitsOf } from '../programme/schema.ts'
import { fill, hasHoles } from '../template/holes.ts'
import { DATES, readTemplate } from '../template/template.ts'
import { gatherMistakes } from './review.ts'

// How the diplomas are going to be, before having anybody to give them to.

type Look = Pick<Institution, 'color' | 'logo' | 'diploma' | 'timeZone'>

export interface PreviewOptions {
  /** Of a credential: its colour and its logo, or its design. */
  institution?: Look | undefined
  now?: Date
}

export interface Preview {
  /** The first page of each diploma, in each language and for two people: one with a name as most of them, and one with a very long one. */
  pdf: Uint8Array
  /** How many there are. */
  pages: number
  /** What would stop the credentials from being generated. */
  mistakes: Mistake[]
  /** What the design says and has no effect. */
  notes: Mistake[]
}

/** Invented. The long one is as long as the longest ones that a university of ours has every year. */
const PEOPLE: readonly Student[] = [
  { id: '0001', givenName: 'Inés', familyName: 'Muestra Ejemplo' },
  {
    id: '0002',
    givenName: 'María de los Ángeles',
    familyName: 'Fernández-Villaverde y Ruiz de la Concepción',
  },
]
const LONG_NAME = `${PEOPLE[1]!.givenName} ${PEOPLE[1]!.familyName}`

/** With a programme, the diplomas of who passes all of it. With a credential, its own, and with a template, the one of each hole. */
export async function previewDiplomas(
  source: { programme: Programme; institution: Institution } | { credential: Uint8Array | string | object },
  { institution, now = new Date() }: PreviewOptions = {},
): Promise<Preview> {
  const contents =
    'programme' in source
      ? ofProgramme(source.programme, source.institution, now)
      : await ofCredential(source.credential, { institution, now })
  const design = await designOf('programme' in source ? source.institution : institution)
  const pages = contents.map((content, index) => ({ name: `página ${index + 1}`, contents: [content] }))
  const found = design ? await gatherMistakes(design, pages) : { mistakes: [], notes: [] }
  const pdf = await drawPdf(contents, { design, onlyFirst: true, creator: PREVIEW })
  return { pdf, pages: contents.length, ...found }
}

function ofProgramme(programme: Programme, institution: Institution, now: Date): DiplomaContent[] {
  const date = now.toISOString().slice(0, 10)
  const grades = PEOPLE.flatMap((student) =>
    unitsOf(programme).map((unit) => ({
      student,
      unit,
      date,
      marks: new Map<string, Mark>(
        unit.assessment.parts.map(({ code }) => [code, unit.assessment.scale === 'pass-fail' ? 'pass' : 950]),
      ),
      requirementsNotMet: [],
      entryProven: true,
    })),
  )
  const credentials = recordsOf(programme, grades).map((record) =>
    buildCredentials(record, { institution, programme, now }),
  )
  // The same diploma for the two of them together, to compare them.
  return credentials[0]!.flatMap((_, index) =>
    languagesOf(programme).flatMap((language) =>
      credentials.map((own) => contentOf(own[index]!.credential, language, institution)),
    ),
  )
}

async function ofCredential(
  given: Uint8Array | string | object,
  options: { institution: Look | undefined; now: Date },
): Promise<DiplomaContent[]> {
  const { credential } = readCredential(given)
  const contents = await contentsFor(
    withoutDiploma(hasHoles(credential) ? filledIn(given, options) : credential),
    options,
  )
  return contents.flatMap((content) => [content, { ...content, student: LONG_NAME }])
}

/** The credits, a mark, and the hours of `PT{{hours}}H`. */
const NUMBERS = ['point', 'value', 'workload', 'volumeOfLearning', 'duration']

/** In each hole, its own name. */
function filledIn(
  given: Uint8Array | string | object,
  { institution, now }: { institution: Look | undefined; now: Date },
): Credential {
  const text = given instanceof Uint8Array || typeof given === 'string' ? given : JSON.stringify(given)
  const today = startOf(now.toISOString().slice(0, 10), institution?.timeZone ?? 'Europe/Madrid')
  return fill(readTemplate(text).credential, ({ name }, property) =>
    DATES.includes(property) ? today : NUMBERS.includes(property) ? '1' : name,
  ) as Credential
}

/** If it already has one, it is the one of before. */
function withoutDiploma(credential: Credential): Credential {
  const { individualDisplay: _, ...display } = (credential.displayParameter ?? {}) as Record<string, unknown>
  return { ...credential, displayParameter: display } as Credential
}
