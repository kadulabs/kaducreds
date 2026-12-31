import { contentOf } from '../diploma/content.ts'
import { drawPages, drawPdf } from '../diploma/render.ts'
import { validateCredential } from '../elm/validate.ts'
import { KaducredsError } from '../errors.ts'
import type { Institution } from '../institution.ts'
import type { Language } from '../languages.ts'
import type { Student } from '../programme/read-grades.ts'
import type { StudentRecord } from '../programme/results.ts'
import { languagesOf } from '../programme/review-programme.ts'
import type { Programme } from '../programme/schema.ts'
import { buildCredentials } from './build-credential.ts'
import { withPictures } from './pictures.ts'

export interface IssueOptions {
  institution: Institution
  programme: Programme
  /** What `readGrades` gives. */
  records: readonly StudentRecord[]
  /** When they are issued. */
  now?: Date
}

export interface IssuedCredential {
  student: Student
  /** The code of the microcredential, or the one of the programme. */
  code: string
  /** Without sealing yet. */
  credential: IssuedDocument
  /** The diploma, in all the languages of the programme. It is a copy: what counts is the credential, once it is sealed. */
  pdf: Uint8Array
}
type IssuedDocument = ReturnType<typeof withPictures>

/** The codes of what a student gets. */
export const codesFor = ({ results, award }: StudentRecord, { code, finalProject }: Programme): string[] => [
  ...results.filter(({ unit, passed }) => passed && unit !== finalProject).map(({ unit }) => unit.code),
  ...(award.awarded ? [code] : []),
]

/**
 * Generate the credentials of some students, one by one: with many students, all of them would not fit in the memory. Each
 * one has already been checked with the European rules.
 */
export async function* issueCredentials(options: IssueOptions): AsyncGenerator<IssuedCredential> {
  const { institution, programme, records, now = new Date() } = options
  const languages = languagesOf(programme)
  for (const record of records)
    for (const { code, credential } of buildCredentials(record, { institution, programme, now })) {
      const contents = languages.map((language) => contentOf(credential, language, institution))
      const pictures = new Map<Language, Uint8Array[]>()
      for (const [index, language] of languages.entries())
        pictures.set(language, await drawPages(contents[index]!))
      const complete = withPictures(credential, pictures)
      const { valid, problems } = await validateCredential(complete)
      if (!valid) throw new KaducredsError('issued-not-valid', { code, problems })
      yield { student: record.student, code, credential: complete, pdf: await drawPdf(contents) }
    }
}
