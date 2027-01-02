import type { Language } from '../languages.ts'
import type { PartKind } from '../reading/document.ts'

// The words of the diploma that are not in the credential.

interface Words {
  certifies: string
  hasPassed: string
  /** Before the name of something that is not a programme of ours. */
  has: Record<Exclude<PartKind, 'person' | 'issuer' | 'credential'>, string>
  notice(organisation: string): string
  pageOf(page: number, pages: number): string
  facts: Record<
    | 'credits'
    | 'work'
    | 'grade'
    | 'level'
    | 'date'
    | 'student'
    | 'mode'
    | 'languages'
    | 'setting'
    | 'fields'
    | 'period'
    | 'issuer'
    | 'taxId'
    | 'address'
    | 'website'
    | 'quality',
    string
  >
  hours(hours: string): string
  period(start: string, end: string): string
  sections: Record<'about' | 'details' | 'units' | 'outcomes' | 'assessment' | 'grades' | 'issuer', string>
  headings: Record<
    'description' | 'profile' | 'entry' | 'subjects' | 'notes' | 'assessed' | 'scale' | 'supervision',
    string
  >
  /** What each part of a credential is about. */
  parts: Record<PartKind, string>
  name: string
  until: string
  yes: string
  no: string
  skills: string
  assessment: { part: string; weight: string; grade: string; total: string }
  units: { unit: string; credits: string; date: string; grade: string }
}

const es: Words = {
  certifies: 'certifica que',
  hasPassed: 'ha superado',
  has: {
    achievement: 'ha obtenido',
    activity: 'ha participado en',
    entitlement: 'tiene derecho a',
    assessment: 'ha hecho',
    claim: 'tiene',
  },
  notice: (organisation) =>
    `Esta copia no demuestra nada por sí sola. Lo que vale es el fichero de la credencial digital, con el sello electrónico de quien la emite (${organisation}). Cualquiera puede comprobarlo en el visor de Europass.`,
  pageOf: (page, pages) => `Página ${page} de ${pages}`,
  facts: {
    credits: 'Créditos',
    work: 'Dedicación',
    grade: 'Calificación',
    level: 'Nivel europeo',
    date: 'Fecha',
    student: 'Identificador de estudiante',
    mode: 'Modalidad',
    languages: 'Idioma',
    setting: 'Tipo de enseñanza',
    fields: 'Área de estudio',
    period: 'Periodo',
    issuer: 'Nombre',
    taxId: 'Identificación fiscal',
    address: 'Dirección',
    website: 'Página web',
    quality: 'Garantía de calidad',
  },
  hours: (hours) => `${hours} horas`,
  period: (start, end) => `Del ${start} al ${end}`,
  sections: {
    about: 'Qué es',
    details: 'Datos',
    units: 'De qué se compone',
    outcomes: 'Resultados de aprendizaje',
    assessment: 'Cómo se ha evaluado',
    grades: 'Calificaciones',
    issuer: 'Quién lo emite',
  },
  headings: {
    description: 'De qué trata',
    profile: 'Para qué prepara',
    entry: 'Requisitos de acceso',
    subjects: 'Contenido',
    notes: 'Además',
    assessed: 'Qué se evalúa',
    scale: 'Escala',
    supervision: 'Supervisión',
  },
  parts: {
    person: 'De quién es',
    achievement: 'Qué es',
    assessment: 'Cómo se ha evaluado',
    activity: 'Qué ha hecho',
    entitlement: 'A qué da derecho',
    claim: 'Además',
    issuer: 'Quién lo emite',
    credential: 'La credencial',
  },
  name: 'Nombre',
  until: 'Vale hasta',
  yes: 'Sí',
  no: 'No',
  skills: 'En la clasificación europea ESCO',
  assessment: { part: 'Prueba', weight: 'Peso', grade: 'Nota', total: 'Calificación final' },
  units: { unit: 'Parte', credits: 'ECTS', date: 'Fecha', grade: 'Calificación' },
}

const en: Words = {
  certifies: 'certifies that',
  hasPassed: 'has passed',
  has: {
    achievement: 'has obtained',
    activity: 'has taken part in',
    entitlement: 'is entitled to',
    assessment: 'has taken',
    claim: 'has',
  },
  notice: (organisation) =>
    `This copy proves nothing by itself. What counts is the file of the digital credential, with the electronic seal of its issuer (${organisation}). Anyone can check it in the Europass viewer.`,
  pageOf: (page, pages) => `Page ${page} of ${pages}`,
  facts: {
    credits: 'Credits',
    work: 'Workload',
    grade: 'Grade',
    level: 'European level',
    date: 'Date',
    student: 'Student identifier',
    mode: 'Mode',
    languages: 'Language',
    setting: 'Type of learning',
    fields: 'Field of study',
    period: 'Period',
    issuer: 'Name',
    taxId: 'Tax identification',
    address: 'Address',
    website: 'Website',
    quality: 'Quality assurance',
  },
  hours: (hours) => `${hours} hours`,
  period: (start, end) => `From ${start} to ${end}`,
  sections: {
    about: 'What it is',
    details: 'Details',
    units: 'What it is made of',
    outcomes: 'Learning outcomes',
    assessment: 'How it was assessed',
    grades: 'Grades',
    issuer: 'Who issues it',
  },
  headings: {
    description: 'What it is about',
    profile: 'What it prepares for',
    entry: 'Entry requirements',
    subjects: 'Contents',
    notes: 'In addition',
    assessed: 'What is assessed',
    scale: 'Scale',
    supervision: 'Supervision',
  },
  parts: {
    person: 'Whose it is',
    achievement: 'What it is',
    assessment: 'How it was assessed',
    activity: 'What was done',
    entitlement: 'What it entitles to',
    claim: 'In addition',
    issuer: 'Who issues it',
    credential: 'The credential',
  },
  name: 'Name',
  until: 'Valid until',
  yes: 'Yes',
  no: 'No',
  skills: 'In the European classification ESCO',
  assessment: { part: 'Assessment', weight: 'Weight', grade: 'Mark', total: 'Final grade' },
  units: { unit: 'Part', credits: 'ECTS', date: 'Date', grade: 'Grade' },
}

export const diplomaWords: Record<Language, Words> = { es, en }
