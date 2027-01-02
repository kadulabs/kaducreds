import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Config } from '../config.ts'
import type { Mistake } from '../data/mistakes.ts'
import { hasCode } from '../errors.ts'
import { openInstitution } from '../institution.ts'
import { codesFor, issueCredentials } from '../issue/issue.ts'
import { readGrades } from '../programme/read-grades.ts'
import { readProgramme } from '../programme/read-programme.ts'
import type { StudentRecord } from '../programme/results.ts'
import { isTemplate } from '../template/template.ts'
import { type Programme, isDegree } from '../programme/schema.ts'
import { readWithEsco } from './esco.ts'
import { CommandError, DEFAULT_CONFIG, assertFree, findConfig, read } from './files.ts'
import { registerOf } from './revoke.ts'
import { checkTemplate, issueTemplate } from './template.ts'
import type { Outcome, Output } from './run.ts'
import {
  describeIssuing,
  describeMistakesOf,
  describeProgramme,
  describeRecords,
  messages,
  mistakesInJson,
  toJson,
} from './texts.ts'

// The commands that start in the data of a programme. If it is a credential with holes, they are the ones of `template.ts`.

/** How a Word document starts. */
const ZIP = Buffer.from('PK')

interface Data {
  programme: Programme
  records?: StudentRecord[]
  /** What could not be checked. The rest is right. */
  notChecked?: ['esco']
}

/** What the files have, or what is wrong in the first one that is not right: the second one needs the first one. */
export async function readData(
  { file: programmeFile, content }: { file: string; content: Uint8Array },
  gradesFile: string | undefined,
  config: Config | undefined,
  { error: warn }: Output,
): Promise<Data | { file: string; mistakes: readonly Mistake[] }> {
  let file = programmeFile
  try {
    if (ZIP.equals(content.subarray(0, ZIP.length)))
      throw new CommandError(messages.isWord(file), { showHelp: false })
    const { value: programme, checked } = await readWithEsco(
      (esco) => readProgramme(content, { esco }),
      config?.esco,
      warn,
    )
    const data: Data = { programme, ...(!checked && { notChecked: ['esco'] }) }
    if (gradesFile === undefined) return data
    file = gradesFile
    return { ...data, records: readGrades(await read(file), programme) }
  } catch (error) {
    if (!hasCode(error, 'programme-wrong') && !hasCode(error, 'grades-wrong')) throw error
    return { file, mistakes: error.details.mistakes }
  }
}

export async function check(
  files: readonly string[],
  { config, json = false }: { config?: string | undefined; json?: boolean | undefined },
  output: Output,
): Promise<Outcome> {
  const [programmeFile, gradesFile, other] = files
  if (programmeFile === undefined) throw new CommandError(messages.programmeMissing())
  if (other !== undefined) throw new CommandError(messages.tooMany(other))
  const own = await findConfig(config)
  const content = await read(programmeFile)
  if (isTemplate(content))
    return checkTemplate({ file: programmeFile, content, table: gradesFile }, own, json)
  const data = await readData({ file: programmeFile, content }, gradesFile, own, output)
  if ('mistakes' in data)
    return {
      state: 'notValid',
      text: json ? mistakesInJson(data) : describeMistakesOf(data.file, data.mistakes),
    }
  const { programme, records, notChecked } = data
  const state = notChecked ? 'undetermined' : 'ok'
  if (json) return { state, text: toJson({ correct: true, ...summaryOf(data) }) }
  return {
    state,
    text: [describeProgramme(programme), ...(records ? [describeRecords(records, programme)] : [])].join(
      '\n\n',
    ),
  }
}

/** Without the names of the students: the identifier is enough for another program. */
const summaryOf = ({ programme, records, notChecked }: Data) => ({
  notChecked,
  ...(isDegree(programme) && { programme: { code: programme.code, ects: programme.ects } }),
  ...(records && {
    students: records.map((record) => ({
      id: record.student.id,
      credentials: codesFor(record, programme),
      results: record.results.map(({ unit, passed, mark, requirementsNotMet }) => ({
        unit: unit.code,
        passed,
        mark: typeof mark === 'number' ? mark / 100 : mark,
        requirementsNotMet,
      })),
      award: record.award,
    })),
  }),
})

export async function issue(
  files: readonly string[],
  {
    config: configFile,
    output = 'credentials',
  }: { config?: string | undefined; output?: string | undefined },
  terminal: Output,
): Promise<Outcome> {
  const [programmeFile, gradesFile, other] = files
  if (programmeFile === undefined || gradesFile === undefined)
    throw new CommandError(messages.programmeAndGrades())
  if (other !== undefined) throw new CommandError(messages.tooMany(other))
  const config = await findConfig(configFile)
  const content = await read(programmeFile)
  if (isTemplate(content))
    return issueTemplate({ file: programmeFile, content, table: gradesFile }, config, output, terminal)
  if (!config?.institution) {
    const message = messages.institutionMissing(configFile ?? DEFAULT_CONFIG, config !== undefined)
    throw new CommandError(message, { showHelp: false })
  }
  const institution = await openInstitution(config.institution)
  const data = await readData({ file: programmeFile, content }, gradesFile, config, terminal)
  if ('mistakes' in data)
    throw new CommandError(describeMistakesOf(data.file, data.mistakes), { showHelp: false })
  const { programme, records = [] } = data

  const fileOf = (id: string, code: string, extension: string): string =>
    join(output, `${id}-${code}.${extension}`)
  const wanted = records.flatMap((record) =>
    codesFor(record, programme).map((code) => ({ id: record.student.id, code })),
  )
  // Before writing the first one: with half of them from today and half from another day, nobody would know which is which.
  for (const { id, code } of wanted)
    for (const extension of ['jsonld', 'pdf']) await assertFree(fileOf(id, code, extension))
  await mkdir(output, { recursive: true })
  for await (const { student, code, credential, pdf } of issueCredentials({
    institution,
    programme,
    records,
    status: config.status && (await registerOf(config.status)),
  })) {
    const file = fileOf(student.id, code, 'jsonld')
    await writeFile(file, `${toJson(credential)}\n`, { flag: 'wx' })
    await writeFile(fileOf(student.id, code, 'pdf'), pdf, { flag: 'wx' })
    terminal.out(describeIssuing.issued(file))
  }
  return {
    state: data.notChecked ? 'undetermined' : 'ok',
    text: describeIssuing.summary(wanted.length, records.length, output, config.status?.list),
  }
}
