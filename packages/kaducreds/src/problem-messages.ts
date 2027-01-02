import type { Problem } from './elm/validate.ts'

// What is wrong in a credential, for who has written it. In Spanish, as in all the project.

/** What has to be written, for each type of data that is often wrong. */
const WANTED: Record<string, string> = {
  dateTime: 'una fecha con su hora, como «2026-11-20T00:00:00+01:00»',
  duration: 'una duración, como «PT8H», que son ocho horas',
  langString: 'un texto con su idioma, como { "es": "…" }',
}
/** The reasons that a person can understand. The others are said as they come. */
const REASONS: Record<string, (wanted: string, value: string) => string> = {
  MinCount: () => 'falta',
  MaxCount: () => 'hay más de los que puede haber',
  UniqueLang: () => 'hay más de un texto en el mismo idioma',
  Datatype: (wanted) => `tiene que ser ${WANTED[wanted] ?? wanted}`,
  Class: (wanted) => `no es lo que pide el modelo europeo${wanted && `: tiene que ser ${wanted}`}`,
  Node: (wanted) => `no es lo que pide el modelo europeo (${wanted})`,
  Or: () => 'no es ninguna de las cosas que admite el modelo europeo',
  'invalid property': () => 'no es una propiedad del modelo europeo',
  'relative @type reference': (_, value) => `«${value}» no es un tipo del modelo europeo`,
  'relative object reference': (_, value) =>
    `«${value}» está donde tiene que ir un objeto, o la dirección que lo identifica`,
  'unknown context': (_, value) => `«${value}» no es ninguno de los europeos`,
}

/** In which part of the credential. Inside the file, some have a name that is only of this time. */
function placeOf({ node, type, title }: Problem): string {
  const name = title ? `«${title}»` : /^(_:)?[bn]\d/.test(node ?? '') ? '' : node
  const place = [type, name].filter(Boolean).join(' ')
  return place && `(en ${place})`
}

export function describeProblem(problem: Problem): string {
  const { property, message, rule = '', value = '' } = problem
  const wanted = /<.*[/#](.+)>/.exec(message)?.[1] ?? ''
  const text =
    message === '∅'
      ? 'no tiene ninguna propiedad del modelo europeo'
      : (REASONS[rule]?.(wanted, value) ?? message)
  return [property && `${property}:`, text, placeOf(problem)].filter(Boolean).join(' ')
}
