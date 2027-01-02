import { mkdir, writeFile } from 'node:fs/promises'
import { join, parse } from 'node:path'
import type { Config } from '../config.ts'
import { hasCode } from '../errors.ts'
import { openInstitution } from '../institution.ts'
import { issueFromTemplate } from '../template/issue.ts'
import { type TemplateRecords, readRecords } from '../template/records.ts'
import { type Template, readTemplate } from '../template/template.ts'
import { CommandError, assertFree, read } from './files.ts'
import { registerOf } from './revoke.ts'
import type { Outcome, Output } from './run.ts'
import { describeIssuing, describeMistakesOf, describeTemplate, mistakesInJson, toJson } from './texts.ts'

// The same commands as for a programme, for a credential with holes and its table.

export interface TemplateFiles {
  file: string
  content: Uint8Array
  table: string | undefined
}

type Read = ({ template: Template } & Partial<TemplateRecords>) | Parameters<typeof mistakesInJson>[0]

/** What the files have, or what is wrong in the first one that is not right. */
async function readAll({ file, content, table }: TemplateFiles, config: Config | undefined): Promise<Read> {
  let current = file
  try {
    const template = readTemplate(content)
    if (table === undefined) return { template }
    current = table
    return { template, ...(await readRecords(await read(table), template, config?.institution)) }
  } catch (error) {
    if (!hasCode(error, 'template-wrong') && !hasCode(error, 'table-wrong')) throw error
    return { file: current, mistakes: error.details.mistakes }
  }
}

export async function checkTemplate(
  files: TemplateFiles,
  config: Config | undefined,
  json: boolean,
): Promise<Outcome> {
  const data = await readAll(files, config)
  if ('mistakes' in data)
    return {
      state: 'notValid',
      text: json ? mistakesInJson(data) : describeMistakesOf(data.file, data.mistakes),
    }
  const { template, records, unused } = data
  const text = json
    ? toJson({
        correct: true,
        columns: template.columns.map(({ name, optional }) => ({ name, optional })),
        credentials: records?.map(({ id }) => id),
        unused,
      })
    : [
        describeTemplate.columns(template.columns),
        ...(records ? [describeTemplate.records(records.length, unused ?? [])] : []),
      ].join('\n\n')
  return { state: 'ok', text }
}

export async function issueTemplate(
  files: TemplateFiles,
  config: Config | undefined,
  directory: string,
  { out }: Output,
): Promise<Outcome> {
  const data = await readAll(files, config)
  if ('mistakes' in data)
    throw new CommandError(describeMistakesOf(data.file, data.mistakes), { showHelp: false })
  const { records = [], unused = [] } = data
  const { name } = parse(files.file)
  const fileOf = (id: string, extension: string): string => join(directory, `${id}-${name}.${extension}`)
  // Before writing the first one, as with the ones of a programme.
  for (const { id } of records)
    for (const extension of ['jsonld', 'pdf']) await assertFree(fileOf(id, extension))
  await mkdir(directory, { recursive: true })
  const institution = config?.institution && (await openInstitution(config.institution))
  const status = config?.status && (await registerOf(config.status))
  for await (const { id, credential, pdf } of issueFromTemplate({ records, institution, status })) {
    const file = fileOf(id, 'jsonld')
    await writeFile(file, `${toJson(credential)}\n`, { flag: 'wx' })
    await writeFile(fileOf(id, 'pdf'), pdf, { flag: 'wx' })
    out(describeIssuing.issued(file))
  }
  return {
    state: 'ok',
    text: [
      ...(unused.length > 0 ? [describeTemplate.unused(unused)] : []),
      describeIssuing.summary(records.length, records.length, directory, config?.status?.list),
    ].join('\n\n'),
  }
}
