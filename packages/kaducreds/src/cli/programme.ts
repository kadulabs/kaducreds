import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Mistake } from '../data/mistakes.ts'
import { hasCode } from '../errors.ts'
import { openInstitution } from '../institution.ts'
import { codesFor, issueCredentials } from '../issue/issue.ts'
import { describeMistake } from '../messages.ts'
import { readGrades } from '../programme/read-grades.ts'
import { readProgramme } from '../programme/read-programme.ts'
import type { StudentRecord } from '../programme/results.ts'
import type { Programme } from '../programme/schema.ts'
import { CommandError, DEFAULT_CONFIG, assertFree, findConfig, read } from './files.ts'
import { describeIssuing, describeMistakesOf, describeProgramme, describeRecords, messages } from './texts.ts'

// The commands that start in the data of a programme.

/** How a Word document starts. */
const ZIP = Buffer.from('PK')

interface Data {
  programme: Programme
  records?: StudentRecord[]
}

/** What the files have, or what is wrong in the first one that is not right: the second one needs the first one. */
async function readData(
  programmeFile: string,
  gradesFile: string | undefined,
): Promise<Data | { file: string; mistakes: readonly Mistake[] }> {
  let file = programmeFile
  try {
    const content = await read(file)
    if (content.subarray(0, ZIP.length).equals(ZIP))
      throw new CommandError(messages.isWord(file), { showHelp: false })
    const programme = readProgramme(content)
    if (gradesFile === undefined) return { programme }
    file = gradesFile
    return { programme, records: readGrades(await read(file), programme) }
  } catch (error) {
    if (!hasCode(error, 'programme-wrong') && !hasCode(error, 'grades-wrong')) throw error
    return { file, mistakes: error.details.mistakes }
  }
}

/** What is said, and if everything is right. */
export async function check(
  files: readonly string[],
  { json = false }: { json?: boolean | undefined },
): Promise<{ correct: boolean; text: string }> {
  const [programmeFile, gradesFile, other] = files
  if (programmeFile === undefined) throw new CommandError(messages.programmeMissing())
  if (other !== undefined) throw new CommandError(messages.tooMany(other))
  const data = await readData(programmeFile, gradesFile)
  if ('mistakes' in data) {
    const { file, mistakes } = data
    const explained = mistakes.map((one) => ({ ...one, message: describeMistake(one) }))
    return {
      correct: false,
      text: json ? toJson({ correct: false, file, mistakes: explained }) : describeMistakesOf(file, mistakes),
    }
  }
  const { programme, records } = data
  if (json) return { correct: true, text: toJson({ correct: true, ...summaryOf(data) }) }
  return {
    correct: true,
    text: [describeProgramme(programme), ...(records ? [describeRecords(records, programme)] : [])].join(
      '\n\n',
    ),
  }
}

/** Without the names of the students: the identifier is enough for another program. */
const summaryOf = ({ programme, records }: Data) => ({
  programme: { code: programme.code, ects: programme.ects },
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
  out: (text: string) => void,
): Promise<void> {
  const [programmeFile, gradesFile, other] = files
  if (programmeFile === undefined || gradesFile === undefined)
    throw new CommandError(messages.programmeAndGrades())
  if (other !== undefined) throw new CommandError(messages.tooMany(other))
  const config = await findConfig(configFile)
  if (!config?.institution) {
    const message = messages.institutionMissing(configFile ?? DEFAULT_CONFIG, config !== undefined)
    throw new CommandError(message, { showHelp: false })
  }
  const institution = await openInstitution(config.institution)
  const data = await readData(programmeFile, gradesFile)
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
  })) {
    const file = fileOf(student.id, code, 'jsonld')
    await writeFile(file, `${toJson(credential)}\n`, { flag: 'wx' })
    await writeFile(fileOf(student.id, code, 'pdf'), pdf, { flag: 'wx' })
    out(describeIssuing.issued(file))
  }
  out(describeIssuing.summary(wanted.length, records.length, output))
}

const toJson = (value: unknown): string => JSON.stringify(value, null, 2)
