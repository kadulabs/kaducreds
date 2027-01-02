import type { DiplomaContent, FactName } from '../diploma/diploma.ts'
import { hasConcept } from '../vocabularies.ts'
import type { Names, Value } from './markup.ts'

/** The address of the logo of the configuration. It is not a file of the cover. */
export const LOGO = 'kaducreds:logo'

const FACTS: readonly FactName[] = ['credits', 'work', 'grade', 'level', 'date', 'until']
/** What the credential says in any other place: `credential.credentialSubject.identifier`. */
const ANY = /^credential(?:\.[\w@-]+)+$/

export const names: Names = {
  texts: [
    'student',
    'title',
    'kind',
    'institution',
    'certifies',
    'hasPassed',
    ...FACTS,
    'notice',
    'language',
    'color',
    'secondaryColor',
    'logo',
  ],
  sections: ['programme', 'unit', 'logoForDark'],
  inside: { facts: ['label', 'value'] },
  isOther: (name) => ANY.test(name) || hasConcept('language', name),
}

/** What a cover can ask for, of the diploma of a person in one language. */
export function valueOf(content: DiplomaContent, name: string): Value | undefined {
  const { institution, facts, scope, language } = content
  if (ANY.test(name)) return content.find(name.slice('credential.'.length))
  if ((FACTS as readonly string[]).includes(name)) return facts.find((fact) => fact.name === name)?.value
  switch (name) {
    case 'student':
    case 'title':
    case 'kind':
    case 'certifies':
    case 'hasPassed':
    case 'notice':
    case 'language':
      return content[name]
    case 'institution':
      return institution.name
    case 'color':
    case 'secondaryColor':
      return institution[name]
    case 'logo':
      return institution.logo && LOGO
    case 'logoForDark':
      return institution.logo?.forDark
    case 'facts':
      return facts.map(({ label, value }) => ({ label, value }))
    case 'programme':
    case 'unit':
      return scope === name
    default:
      return name === language
  }
}
