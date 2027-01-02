import type { Credential } from '../elm/credential.ts'
import { drawPages } from '../diploma/render.ts'
import { type PrepareOptions, prepareWith } from '../prepare.ts'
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
  for (const { id, credential: filled } of records) {
    const { credential, drawPdf } = await prepareWith(drawPages, filled, options)
    // A template never has a picture, so it is always drawn here.
    yield { id, credential, pdf: await drawPdf!() }
  }
}
