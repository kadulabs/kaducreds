import { contentOf } from '../diploma/content.ts'
import { type DiplomaToReview, reviewDiplomas } from '../design/review.ts'
import { designOf, drawPages, drawPdf } from '../diploma/render.ts'
import { validateCredential } from '../elm/validate.ts'
import { KaducredsError } from '../errors.ts'
import type { Institution } from '../institution.ts'
import type { Student } from '../programme/read-grades.ts'
import type { StudentRecord } from '../programme/results.ts'
import { languagesOf } from '../programme/review-programme.ts'
import { type Programme, isDegree } from '../programme/schema.ts'
import { type StatusEntry, type StatusRegister, withStatus } from '../status/register.ts'
import { concept } from '../vocabularies.ts'
import { type PlainCredential, buildCredentials } from './build-credential.ts'
import { type Pictures, withPictures } from './pictures.ts'

export interface IssueOptions {
  institution: Institution
  programme: Programme
  /** What `readGrades` gives. */
  records: readonly StudentRecord[]
  /** So that they can be revoked: each one says where to ask for it, and which is its place in that list. */
  status?: StatusRegister | undefined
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
type IssuedDocument = ReturnType<typeof withPictures<PlainCredential>> & { credentialStatus?: StatusEntry }

/** The codes of what a student gets. */
export const codesFor = ({ results, award }: StudentRecord, programme: Programme): string[] => [
  ...results
    .filter(({ unit, passed }) => passed && unit !== programme.finalProject)
    .map(({ unit }) => unit.code),
  ...(award?.awarded && isDegree(programme) ? [programme.code] : []),
]

/**
 * Generate the credentials of some students, one by one: with many students, all of them would not fit in the memory. Each
 * one has already been checked with the European rules.
 */
export async function* issueCredentials(options: IssueOptions): AsyncGenerator<IssuedCredential> {
  const { institution, programme, records, status, now = new Date() } = options
  const languages = languagesOf(programme)
  const contentsOf = (credential: PlainCredential) =>
    languages.map((language) => contentOf(credential, language, institution))
  const design = await designOf(institution)
  if (design) await reviewDiplomas(design, diplomas())
  for (const record of records)
    for (const { code, credential: plain } of buildCredentials(record, { institution, programme, now })) {
      const credential = status ? await withStatus(plain, status) : plain
      const contents = contentsOf(credential)
      const pictures: Pictures[] = []
      for (const [index, language] of languages.entries())
        pictures.push({
          language: concept('language', language),
          pages: await drawPages(contents[index]!, design),
        })
      const complete = withPictures(credential, pictures)
      const { valid, problems } = await validateCredential(complete)
      if (!valid) throw new KaducredsError('issued-not-valid', { code, problems })
      yield { student: record.student, code, credential: complete, pdf: await drawPdf(contents, { design }) }
    }

  function* diplomas(): Generator<DiplomaToReview> {
    for (const record of records)
      for (const { code, credential } of buildCredentials(record, { institution, programme, now }))
        yield { name: `${record.student.id}-${code}`, contents: contentsOf(credential) }
  }
}
