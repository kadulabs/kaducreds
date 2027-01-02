import { readFile, writeFile } from 'node:fs/promises'
import { type Preview, previewDiplomas } from '../design/preview.ts'
import { PREVIEW } from '../diploma/render.ts'
import { openInstitution } from '../institution.ts'
import { isTemplate } from '../template/template.ts'
import { CommandError, DEFAULT_CONFIG, exists, findConfig, read } from './files.ts'
import { readData } from './programme.ts'
import type { Outcome, Output } from './run.ts'
import { describeMistakesOf, describePreview, messages } from './texts.ts'

const DEFAULT_OUTPUT = 'diploma-preview.pdf'

/** Leave in a PDF how the diplomas are going to be, as many times as who designs them needs. */
export async function preview(
  files: readonly string[],
  {
    config: configFile,
    output = DEFAULT_OUTPUT,
  }: { config?: string | undefined; output?: string | undefined },
  terminal: Output,
): Promise<Outcome> {
  const [file, other] = files
  if (file === undefined) throw new CommandError(messages.programmeMissing())
  if (other !== undefined) throw new CommandError(messages.tooMany(other))
  // Nobody wants to delete it each time, but nothing that is not a preview can be lost.
  if ((await exists(output)) && !(await readFile(output)).includes(PREVIEW))
    throw new CommandError(messages.notAPreview(output), { showHelp: false })
  const config = await findConfig(configFile)
  const institution = config?.institution && (await openInstitution(config.institution))
  const content = await read(file)

  let result: Preview
  if (isTemplate(content)) result = await previewDiplomas({ credential: content }, { institution })
  else {
    if (!institution) {
      const message = messages.institutionMissing(configFile ?? DEFAULT_CONFIG, config !== undefined)
      throw new CommandError(message, { showHelp: false })
    }
    const data = await readData({ file, content }, undefined, config, terminal)
    if ('mistakes' in data)
      throw new CommandError(describeMistakesOf(data.file, data.mistakes), { showHelp: false })
    result = await previewDiplomas({ programme: data.programme, institution })
  }
  await writeFile(output, result.pdf)
  return {
    state: result.mistakes.length > 0 ? 'notValid' : 'ok',
    text: describePreview(output, result, institution?.diploma),
  }
}
