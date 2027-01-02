import type { Logo } from '../institution.ts'

/** What the diploma says, already in one language. Nothing is calculated or translated from here on. */
export interface DiplomaContent {
  language: string
  institution: {
    name: string
    /** `#` and six hexadecimal digits. It can be any: very light, very dark, very bright. */
    color: string
    /** Like the other one. The same, if the university only has one. */
    secondaryColor: string
    logo?: Logo
  }
  /** `programme` is a whole degree; `unit` is one of the small courses that make it up, which can also be studied alone. */
  scope: 'programme' | 'unit'
  /** Short: «Microcredencial universitaria», «Título de experto». */
  kind: string
  title: string
  /** «certifica que», between the name of the university and the one of the student. */
  certifies: string
  student: string
  /** «ha superado», between the name of the student and the title. */
  hasPassed: string
  /** Between two and six, short: credits, grade, date, level… */
  facts: Fact[]
  /** The picture proves nothing: what is signed is the file that has it inside. */
  notice: string
  /** «Página 2 de 4» */
  pageOf: (page: number, pages: number) => string
  /** After the first page, in this order. Each one can be longer than a page. */
  sections: Section[]
  /** What the university wants to say and the model has no place for. It is also in the sections. */
  notes: readonly LabelledNote[]
  /** What the credential says in any other place, for who makes their own cover. */
  find: (path: string) => string | undefined
}

export type FactName = 'credits' | 'work' | 'grade' | 'level' | 'date' | 'until'

export interface Fact {
  /** Only the ones of the first page have it. */
  name?: FactName
  label: string
  value: string
}

export interface LabelledNote {
  label: string
  value: string
  /** The label in each language: a cover is the same for all of them. */
  names: readonly string[]
}

export interface Paragraph {
  /** Without one, it takes all the width. With an empty one, it goes on with the one before. */
  heading?: string
  text: string
}

export type Section =
  /** The long ones go after the short ones. */
  | { type: 'facts'; title: string; facts: Fact[]; texts?: Paragraph[] }
  | { type: 'texts'; title: string; texts: Paragraph[] }
  /** What the student knows how to do, and the names that it has in the European classification of skills. */
  | {
      type: 'outcomes'
      title: string
      skillsLabel: string
      outcomes: { code: string; kind: string; text: string; skills: string[] }[]
    }
  /** The parts of the assessment, with their weight and the grade of each one, and the final grade. */
  | {
      type: 'assessment'
      title: string
      columns: { part: string; weight: string; grade: string }
      parts: { text: string; weight?: string; grade: string }[]
      total?: { label: string; grade: string }
    }
  /** The courses that make up a programme. */
  | {
      type: 'units'
      title: string
      columns: { unit: string; credits: string; date: string; grade: string }
      units: { code: string; title: string; credits: string; date: string; grade: string }[]
    }
