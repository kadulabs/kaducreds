import { readJson } from '../data/read-json.ts'
import { KaducredsError } from '../errors.ts'
import type { Esco } from '../esco.ts'
import { reviewProgramme } from './review-programme.ts'
import { type Programme, ProgrammeSchema } from './schema.ts'

export interface ReadOptions {
  /** To check also what the programme says of ESCO. */
  esco?: Esco | undefined
}

/** Read the data of a programme, or say everything that is wrong: an error `programme-wrong`, with its `mistakes`. */
export function readProgramme(content: Uint8Array | string, { esco }: ReadOptions = {}): Programme {
  const text = typeof content === 'string' ? content : Buffer.from(content).toString('utf8')
  const { value, mistakes } = readJson(text.replace(/^\uFEFF/, ''), ProgrammeSchema, (programme, source) =>
    reviewProgramme(programme as Programme, source, esco),
  )
  if (mistakes.length > 0) throw new KaducredsError('programme-wrong', { mistakes })
  return value as Programme
}
