import type { Language } from '../languages.ts'

// The words of the diploma that are not in the credential.

interface Words {
  certifies: string
  hasPassed: string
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
  skills: string
  assessment: { part: string; weight: string; grade: string; total: string }
  units: { unit: string; credits: string; date: string; grade: string }
}

const es: Words = {
  certifies: 'certifica que',
  hasPassed: 'ha superado',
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
  skills: 'En la clasificación europea ESCO',
  assessment: { part: 'Prueba', weight: 'Peso', grade: 'Nota', total: 'Calificación final' },
  units: { unit: 'Parte', credits: 'ECTS', date: 'Fecha', grade: 'Calificación' },
}

const en: Words = {
  certifies: 'certifies that',
  hasPassed: 'has passed',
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
  skills: 'In the European classification ESCO',
  assessment: { part: 'Assessment', weight: 'Weight', grade: 'Mark', total: 'Final grade' },
  units: { unit: 'Part', credits: 'ECTS', date: 'Date', grade: 'Grade' },
}

export const diplomaWords: Record<Language, Words> = { es, en }
