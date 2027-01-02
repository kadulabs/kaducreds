import { writeFile } from 'node:fs/promises'
import { join, parse } from 'node:path'
import type { Mistake } from '../data/mistakes.ts'
import { hasCode } from '../errors.ts'
import { type WordProgramme, readProgrammeFromWord } from '../word/read-word.ts'
import { readWithEsco } from './esco.ts'
import { CommandError, assertFree, findConfig, read } from './files.ts'
import type { Outcome, Output } from './run.ts'
import { describeImport, describeMistakesOf, describeProgramme, messages } from './texts.ts'

/** With it, the editors help who changes the file. */
const SCHEMA =
  'https://raw.githubusercontent.com/kadulabs/kaducreds/main/packages/kaducreds/resources/programme.schema.json'

/** Write in JSON the data of a programme that are in a Word document. */
export async function importProgramme(
  files: readonly string[],
  values: { config?: string | undefined; output?: string | undefined },
  { error: warn }: Output,
): Promise<Outcome> {
  const [file, other] = files
  if (file === undefined) throw new CommandError(messages.documentMissing())
  if (other !== undefined) throw new CommandError(messages.tooMany(other))
  const config = await findConfig(values.config)
  const content = await read(file)
  let imported: { value: WordProgramme; checked: boolean }
  try {
    imported = await readWithEsco(
      (esco) => readProgrammeFromWord(content, { ...config?.word, esco }),
      config?.esco,
      warn,
    )
  } catch (error) {
    if (!hasCode(error, 'programme-wrong')) throw error
    return { state: 'notValid', text: describeMistakesOf(file, error.details.mistakes as readonly Mistake[]) }
  }
  const { programme, ignored } = imported.value
  const { dir, name } = parse(file)
  const output = values.output ?? join(dir, `${name}.json`)
  await assertFree(output)
  // `wx`: somebody can have corrected it by hand.
  await writeFile(output, `${JSON.stringify({ $schema: SCHEMA, ...programme }, null, 2)}\n`, { flag: 'wx' })
  return {
    state: imported.checked ? 'ok' : 'undetermined',
    text: [
      describeProgramme(programme),
      ...ignored.map(describeImport.ignored),
      describeImport.done(output),
    ].join('\n'),
  }
}
