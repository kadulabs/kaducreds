import type { Credential } from '../elm/credential.ts'
import type { DiplomaContent } from '../diploma/diploma.ts'
import { type DiplomaToReview, reviewDiplomas } from '../design/review.ts'
import { designOf, drawPages } from '../diploma/render.ts'
import { type PrepareOptions, contentsFor, prepareWith } from '../prepare.ts'
import type { TemplateRecord } from './records.ts'

export interface TemplateIssueOptions extends PrepareOptions {
  records: readonly TemplateRecord[]
}

export interface FilledCredential {
  /** The one of the table. */
  id: string
  /** Ready to be sealed. */
  credential: Credential
  /** The diploma. It is a copy: what counts is the credential, once it is sealed. */
  pdf: Uint8Array
}

/** Finish the credentials that come from a template: what is the same in all of them, the diploma and its place in the list. */
export async function* issueFromTemplate({
  records,
  ...options
}: TemplateIssueOptions): AsyncGenerator<FilledCredential> {
  const design = await designOf(options.institution)
  if (design) await reviewDiplomas(design, diplomas())
  for (const { id, credential: filled } of records) {
    const draw = (content: DiplomaContent) => drawPages(content, design)
    const { credential, drawPdf } = await prepareWith(draw, filled, options, design)
    // A template never has a picture, so it is always drawn here.
    yield { id, credential, pdf: await drawPdf!() }
  }

  async function* diplomas(): AsyncGenerator<DiplomaToReview> {
    for (const { id, credential } of records)
      yield { name: id, contents: await contentsFor(credential, options) }
  }
}
