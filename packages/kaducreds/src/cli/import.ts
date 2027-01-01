import { writeFile } from 'node:fs/promises'
import { join, parse } from 'node:path'
import type { Mistake } from '../data/mistakes.ts'
import { hasCode } from '../errors.ts'
import { type WordProgramme, readProgrammeFromWord } from '../word/read-word.ts'
import { CommandError, assertFree, findConfig, read } from './files.ts'
import { describeImport, describeMistakesOf, describeProgramme, messages } from './texts.ts'

/** With it, the editors help who changes the file. */
const SCHEMA =
  'https://raw.githubusercontent.com/kadulabs/kaducreds/main/packages/kaducreds/resources/programme.schema.json'

/** Write in JSON the data of a programme that are in a Word document. What is said, and if everything is right. */
export async function importProgramme(
  files: readonly string[],
  values: { config?: string | undefined; output?: string | undefined },
): Promise<{ correct: boolean; text: string }> {
  const [file, other] = files
  if (file === undefined) throw new CommandError(messages.documentMissing())
  if (other !== undefined) throw new CommandError(messages.tooMany(other))
  const config = await findConfig(values.config)
  let imported: WordProgramme
  try {
    imported = readProgrammeFromWord(await read(file), config?.word)
  } catch (error) {
    if (!hasCode(error, 'programme-wrong')) throw error
    return { correct: false, text: describeMistakesOf(file, error.details.mistakes as readonly Mistake[]) }
  }
  const { programme, ignored } = imported
  const { dir, name } = parse(file)
  const output = values.output ?? join(dir, `${name}.json`)
  await assertFree(output)
  // `wx`: somebody can have corrected it by hand.
  await writeFile(output, `${JSON.stringify({ $schema: SCHEMA, ...programme }, null, 2)}\n`, { flag: 'wx' })
  return {
    correct: true,
    text: [
      describeProgramme(programme),
      ...ignored.map(describeImport.ignored),
      describeImport.done(output),
    ].join('\n'),
  }
}
