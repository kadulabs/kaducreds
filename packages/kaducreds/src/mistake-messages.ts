import type { Problem } from './elm/validate.ts'
import { describeProblem } from './problem-messages.ts'

// What is wrong in the data of a programme, in a template or in a table, and how to correct it. In Spanish, as in all the project.

const quoted = (items: readonly string[]): string => items.map((item) => `«${item}»`).join(', ')
const shorten = (value: unknown): string => {
  const text = JSON.stringify(value) ?? 'nada'
  return text.length > 60 ? `${text.slice(0, 57)}…` : text
}
const orSimilar = (similar: string | undefined): string => (similar ? ` ¿Querías decir «${similar}»?` : '')
const JSON_HINTS = {
  'extra-comma': 'sobra una coma, o falta un valor',
  'missing-comma': 'falta una coma al final',
  quotes: 'los nombres y los textos van entre comillas dobles',
  colon: 'entre el nombre de un campo y su valor van dos puntos',
  'broken-text':
    'unas comillas no se cierran, o hay un salto de línea dentro de un texto, que se escribe \\n',
  unfinished: 'el fichero se acaba antes de tiempo, y falta cerrar alguna llave o algún corchete',
  'more-than-one': 'sobra algo después del final',
}
export type JsonHint = keyof typeof JSON_HINTS

const NOT_READ: Readonly<Record<string, string>> = {
  '<script>': 'hay un programa («<script>»), y no se ejecuta ninguno. Quítalo.',
  '<link>':
    '«<link>» no se lee. El CSS va dentro de «<style>», y las letras, en la carpeta de la portada, con «@font-face».',
  '@import':
    '«@import» no se lee. El CSS va dentro de «<style>», y las letras, en la carpeta de la portada, con «@font-face».',
}
const FILE_PROBLEMS = {
  missing: 'no está en la carpeta de la portada.',
  outside: 'está fuera de la carpeta de la portada. Cópialo dentro.',
  remote: 'está en otra web, y no se descarga nada. Guárdalo en la carpeta de la portada.',
  unreadable: 'no se puede leer: no es una imagen, o está dañada.',
}

export const mistakeMessages = {
  // The cover of the diploma
  'cover-name-unknown': ({
    name,
    similar,
    names,
  }: {
    name: string
    similar: string | undefined
    names: readonly string[]
  }) =>
    `«{{${name}}}» no existe.${similar ? ` ¿Querías decir «{{${similar}}}»?` : ` Los datos son ${quoted(names)}. Cualquier otro, por su sitio en la credencial: «{{credential.credentialSubject.identifier}}».`}`,
  'cover-hole-broken': () => 'unas llaves no están bien. Un dato se escribe así: «{{student}}».',
  'cover-section-open': ({ name }: { name: string }) =>
    `«{{#${name}}}» no se cierra. Falta «{{/${name}}}» donde acaba.`,
  'cover-section-not-open': ({ name, open }: { name: string; open: string | undefined }) =>
    `«{{/${name}}}» no cierra nada.${open ? ` Aquí hay que cerrar antes «{{/${open}}}».` : ''}`,
  'cover-not-read': ({ what }: { what: string }) => NOT_READ[what] ?? `«${what}» no se lee. Quítalo.`,
  'cover-page-wrong': ({ value }: { value: string }) =>
    `el tamaño «${value}» no se admite. La portada es «A4 landscape» (horizontal) o «A4 portrait» (vertical).`,
  'cover-value-empty': ({ name }: { name: string }) =>
    `«{{${name}}}» está vacío. Si alguien puede no tenerlo, pon ese trozo entre «{{#${name}}}» y «{{/${name}}}».${name.startsWith('note.') ? ' Si lo tienen todos, mira que el rótulo esté igual que en los datos.' : ''}`,
  'cover-file-wrong': ({ file, why }: { file: string; why: keyof typeof FILE_PROBLEMS }) =>
    `«${file}» ${FILE_PROBLEMS[why]}`,
  'cover-letters-missing': ({ letters }: { letters: string }) =>
    `ninguna letra de la portada tiene «${letters}». Añade una que lo tenga a la carpeta, con «@font-face», y ponla al final de «font-family».`,
  'cover-text-out': ({ text }: { text: string }) =>
    `${text} no cabe en su sitio. Dale más espacio, o haz que se encoja: «white-space: nowrap; text-fit: shrink».`,
  'cover-page-full': ({ first }: { first: string }) =>
    `no cabe todo en la página: ${first} y lo que va detrás quedan por debajo. Algo de más arriba ocupa demasiado. Si sólo pasa con los nombres largos, es el nombre.`,
  'cover-texts-over': ({ texts: [one, other] }: { texts: readonly string[] }) =>
    `${one} y ${other} se tapan. Sepáralos o, si uno es un adorno, ponlo en un <svg>.`,
  'cover-font-missing': ({ name }: { name: string }) =>
    `la letra «${name}» no está en la carpeta, y se usa otra. Se añade con «@font-face».`,
  'cover-css-ignored': ({ name }: { name: string }) =>
    `«${name}» no tiene efecto: está mal escrito, o no se admite.`,

  // The file of the programme
  'json-wrong': ({ hint, near }: { hint: JsonHint; near: string }) =>
    `no es JSON correcto: ${JSON_HINTS[hint]}${near ? ` («${near}»)` : ''}.`,
  'field-missing': ({ name, help }: { name: string; help: string | undefined }) =>
    `falta «${name}»${help ? `: ${help}` : ''}.`,
  'field-unknown': ({ name, similar }: { name: string; similar: string | undefined }) =>
    `el campo «${name}» no existe.${orSimilar(similar)}`,
  'field-repeated': () => 'el campo está dos veces.',
  'value-wrong': ({ value, help }: { value: unknown; help: string | undefined }) =>
    `${shorten(value)} no vale.${help ? ` Lo que va aquí: ${help}.` : ''}`,
  'text-wrong': ({ value }: { value: unknown }) =>
    `${shorten(value)} no vale. Tiene que ser un texto, o uno por idioma: { "es": "…", "en": "…" }.`,
  'code-repeated': ({ value }: { value: string }) => `el código «${value}» ya está en otro sitio.`,
  'other-data-empty': ({ label, text, column }: { label: string; text: string; column: string }) =>
    `«${label}» no dice nada. Si es lo mismo para todos, falta su texto («${text}»); si cambia con cada estudiante, su columna en las notas («${column}»).`,
  'other-data-twice': ({ text, column }: { text: string; column: string }) =>
    `tiene «${text}» y «${column}», y sólo puede tener uno: o es lo mismo para todos, o lo dicen las notas.`,
  'column-reserved': ({ value }: { value: string }) =>
    `«${value}» es el nombre de otra columna de las notas. Elige otro código.`,
  'outcome-unknown': ({ value, codes }: { value: string; codes: readonly string[] }) =>
    `«${value}» no está en los resultados de aprendizaje del título, que son ${quoted(codes)}.`,
  'concept-unknown': ({ value, list }: { value: string; list: 'isced-f' | 'language' | 'country' }) =>
    ({
      'isced-f': `«${value}» no es un código de área de estudio (ISCED-F 2013). Están en http://data.europa.eu/snb/isced-f/25831c2.`,
      language: `el idioma «${value}» no se conoce. Se escribe con dos letras, como «es», «en» o «ca».`,
      country: `el país «${value}» no se conoce. Se escribe con dos letras, como «ES» o «PT». Se admiten los del Espacio Económico Europeo.`,
    })[list],
  'time-zone-unknown': ({ value }: { value: string }) =>
    `la zona horaria «${value}» no existe. Son como «Europe/Madrid».`,
  'weight-missing': ({ code, name }: { code: string; name: string }) =>
    `«${code}» no tiene peso («${name}»), y hace falta para calificar de 0 a 10.`,
  'weights-sum': ({ sum }: { sum: number }) => `los pesos suman ${sum}, y tienen que sumar 100.`,
  'not-with-pass-fail': ({ name }: { name: string }) =>
    `«${name}» no tiene sentido si se califica como apto o no apto. Quítalo, o cambia cómo se califica.`,
  'credits-sum': ({ total, sum }: { total: number; sum: number }) =>
    `el título dice ${total} ECTS, y sus partes suman ${sum}.`,
  'translation-missing': ({ language }: { language: string }) =>
    `falta la traducción («${language}»). Si un texto del título está traducido, tienen que estarlo todos.`,
  'esco-unknown': ({ value, version }: { value: string; version: string }) =>
    `«${value}» no está en ESCO ${version}. O está mal copiada, o ESCO la ha retirado. Búscala en https://esco.ec.europa.eu.`,
  'esco-name-wrong': ({
    value,
    name,
    version,
  }: {
    value: string
    name: string
    version: string
    language: string
  }) => `en ESCO ${version}, esa dirección es la de «${name}», y no la de «${value}».`,

  // The Word document
  'table-missing': ({ name }: { name: string }) =>
    `no hay ninguna tabla «${name}». Es el texto de su primera celda. La plantilla: https://github.com/kadulabs/kaducreds/blob/main/docs/issue.md#en-word`,
  'table-repeated': ({ name }: { name: string }) =>
    `la tabla «${name}» está dos veces, y sólo puede haber una.`,
  'table-without-language': ({ languages }: { languages: string }) =>
    `la cabecera no dice en qué idioma están los textos. Falta la columna ${languages}.`,
  'heading-unknown': ({ name, similar }: { name: string; similar: string | undefined }) =>
    name
      ? `«${name}» no es ningún dato de la plantilla.${orSimilar(similar)}`
      : 'hay algo escrito en una fila o en una columna que no tiene rótulo.',
  'heading-missing': ({ name }: { name: string }) => `a la cabecera le falta la columna «${name}».`,
  'heading-repeated': ({ name }: { name: string }) => `«${name}» está dos veces.`,
  'not-translated': ({ value }: { value: string }) =>
    `este dato es el mismo en todos los idiomas: sobra ${shorten(value)}.`,

  // The credential with holes, and its table
  'hole-wrong': ({ value }: { value: string }) =>
    `${shorten(value)} tiene un hueco mal escrito. Se escribe {{nombre}}, con el nombre de la columna.`,
  'holes-missing': () => 'no tiene ningún hueco. Se escriben {{nombre}}, con el nombre de la columna.',
  'hole-without-id': () =>
    'el identificador de la credencial tiene que llevar {{id}}, para que no haya dos iguales. O quítalo, y se pondrá uno.',
  'same-for-all': ({ name }: { name: string }) =>
    `«${name}» sería el mismo para todos. Pon un hueco, como {{nombre}}, o quítalo.`,
  'id-repeated': ({ line }: { line: number }) =>
    `el «id» ya está en la línea ${line}, y da nombre a los ficheros.`,
  'value-missing': ({ name }: { name: string }) =>
    `falta «${name}». Si no todos lo tienen, escribe {{${name}?}} en el modelo.`,
  'credential-wrong': ({ problem, inAll }: { problem: Problem; inAll: boolean }) =>
    `${inAll ? 'en todas las filas, ' : ''}la credencial no cumple el modelo europeo. ${describeProblem(problem)}.`,

  // The file with the grades. Without the data of the student: the line is enough to find them.
  'not-utf8': () =>
    'el fichero no está en UTF-8, y los acentos saldrían mal. En Excel, guárdalo como «CSV UTF-8 (delimitado por comas)».',
  'grades-empty': () => 'no hay ninguna fila.',
  'quote-open': () => 'hay unas comillas que se abren y no se cierran.',
  'column-missing': ({
    name,
    units,
    similar,
  }: {
    name: string
    units: readonly string[] | undefined
    similar?: string | undefined
  }) =>
    `falta la columna «${name}»${units ? `, que hace falta para ${units.join(', ')}` : ''}.${similar ? ` ¿Es la que se llama «${similar}»?` : ''}`,
  'column-unknown': ({ name, similar }: { name: string; similar: string | undefined }) =>
    `la columna «${name}» no se conoce.${orSimilar(similar)}`,
  'column-repeated': ({ name }: { name: string }) => `la columna «${name}» está dos veces.`,
  'cells-count': ({ cells, columns }: { cells: number; columns: number }) =>
    `tiene ${cells} celdas, y la cabecera, ${columns}. Si un texto lleva el separador dentro, va entre comillas.`,
  'cell-empty': ({ name }: { name: string }) => `falta «${name}».`,
  'id-wrong': () =>
    '«id» da nombre a los ficheros, y sólo puede tener letras sin acentos, cifras, puntos y guiones.',
  'email-wrong': () => '«email» no es una dirección de correo.',
  'date-wrong': ({ value }: { value: string }) =>
    `«${value}» no es una fecha. Se escribe con el año delante, como 2026-01-20.`,
  'date-before-start': ({ unit, start }: { unit: string; start: string }) =>
    `la fecha es anterior al comienzo de ${unit}, que es ${start}.`,
  'date-in-future': () => 'la fecha aún no ha llegado, y la credencial no valdría hasta entonces.',
  'yes-or-no': ({ name, value }: { name: string; value: string }) =>
    `«${name}» tiene que ser SÍ o NO, y es «${value}».`,
  'unit-unknown': ({ value, codes }: { value: string; codes: readonly string[] }) =>
    `el título no tiene ninguna parte «${value}». Tiene ${quoted(codes)}.`,
  'row-repeated': ({ unit, line }: { unit: string; line: number }) =>
    `las notas de este estudiante en ${unit} ya están en la línea ${line}.`,
  'student-differs': ({ name, line }: { name: string; line: number }) =>
    `«${name}» no es igual que en la línea ${line}, que es del mismo estudiante.`,
  'mark-missing': ({ name }: { name: string }) =>
    `falta la nota de «${name}». Si no se presentó, no pongas la fila.`,
  'mark-wrong': ({ name, value }: { name: string; value: string }) =>
    `la nota de «${name}» es «${value}», y tiene que ser un número de 0 a 10, con dos decimales como mucho.`,
  'pass-or-fail': ({ name, value }: { name: string; value: string }) =>
    `«${name}» tiene que ser APTO o NO APTO, y es «${value}».`,
  'cell-not-used': ({ name, unit }: { name: string; unit: string }) =>
    `«${name}» no es de ${unit}. Deja la celda vacía.`,
  'own-data-missing': ({ name }: { name: string }) =>
    `falta «${name}». Si este estudiante no lo tiene, escribe un guion: «-».`,
} as const
