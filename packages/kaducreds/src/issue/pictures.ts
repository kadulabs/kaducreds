import { concept } from '../vocabularies.ts'
import { node } from './elm.ts'

/** The pages of the diploma in one language, in PNG. */
export interface Pictures {
  /** As it is in the European vocabulary. */
  language: object
  pages: readonly Uint8Array[]
}

/** Put the pages of the diploma in a credential, in each of its languages. */
export function withPictures<Any extends { displayParameter: object }>(
  credential: Any,
  pictures: readonly Pictures[],
) {
  return {
    ...credential,
    displayParameter: {
      ...(credential.displayParameter as Any['displayParameter']),
      individualDisplay: pictures.map(({ language, pages }) =>
        node('IndividualDisplay', {
          language,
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
