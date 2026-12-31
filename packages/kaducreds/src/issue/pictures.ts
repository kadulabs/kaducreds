import type { Language } from '../languages.ts'
import { concept } from '../vocabularies.ts'
import type { PlainCredential } from './build-credential.ts'
import { node } from './elm.ts'

/** Put the pages of the diploma in a credential, in each of its languages. They are PNG. */
export function withPictures(
  credential: PlainCredential,
  pictures: ReadonlyMap<Language, readonly Uint8Array[]>,
) {
  return {
    ...credential,
    displayParameter: {
      ...credential.displayParameter,
      individualDisplay: Array.from(pictures, ([language, pages]) =>
        node('IndividualDisplay', {
          language: concept('language', language),
          displayDetail: pages.map((page, index) =>
            node('DisplayDetail', {
              page: index + 1,
              image: node('MediaObject', {
                content: Buffer.from(page).toString('base64'),
                contentEncoding: concept('encoding', 'base64'),
                contentType: concept('file-type', 'png'),
              }),
            }),
          ),
        }),
      ),
    },
  }
}
