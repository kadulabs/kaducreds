import type { Certificate } from '../certificates.ts'
import { subjectOf } from '../certificates.ts'

/** A text in one or several languages: `{ "es": "Universidad de Ejemplo" }`. */
type LangString = Record<string, string | string[]>
type OneOrMany<Value> = Value | Value[]

interface Identifier {
  notation?: OneOrMany<string>
}
interface Issuer {
  legalName?: LangString
  registration?: OneOrMany<Identifier>
  eIDASIdentifier?: OneOrMany<Identifier>
  vatIdentifier?: OneOrMany<Identifier>
  taxIdentifier?: OneOrMany<Identifier>
}

export const listOf = <Value>(value: OneOrMany<Value> | null | undefined): Value[] =>
  value === undefined || value === null ? [] : Array.isArray(value) ? value : [value]

export function textOf(text: unknown): string | undefined {
  if (typeof text === 'string') return text
  const { es, ...others } = (text ?? {}) as LangString
  return listOf(es ?? Object.values(others)[0])[0]
}

export type IssuerComparison = 'same' | 'different' | 'not-comparable'

/** `VATES-Q0000000J`, `ESQ0000000J` and `Q0000000J` are the same number of the same organisation. */
function identifierForms(identifier: string): string[] {
  const plain = identifier.toUpperCase().replaceAll(/[^A-Z0-9]/g, '')
  const withoutRegister = /^[A-Z]{5}-/.test(identifier.toUpperCase()) ? plain.slice(5) : plain
  const country = /^[A-Z]{3}([A-Z]{2})-/.exec(identifier.toUpperCase())?.[1]
  return country ? [plain, withoutRegister, `${country}${withoutRegister}`] : [plain]
}

const normalizeName = (name: string): string =>
  name
    .normalize('NFKD')
    .replaceAll(/[^\p{Letter}\p{Number}]+/gu, '')
    .toUpperCase()

/**
 * If the organisation that a credential says that issues it is the one of the certificate that seals it. Without this,
 * any organisation with a seal could issue credentials in the name of another one, and the seal would be right.
 */
export function compareIssuer(issuer: unknown, certificate: Certificate): IssuerComparison {
  const declared = (issuer ?? {}) as Issuer
  const { organization, organizationId } = subjectOf(certificate)
  const identifiers = [
    declared.registration,
    declared.eIDASIdentifier,
    declared.vatIdentifier,
    declared.taxIdentifier,
  ]
    .flatMap((group) => listOf<Identifier>(group))
    .flatMap(({ notation }) => listOf(notation))
  if (identifiers.length > 0 && organizationId) {
    const sealed = identifierForms(organizationId)
    const matches = identifiers.some((one) => identifierForms(one).some((form) => sealed.includes(form)))
    return matches ? 'same' : 'different'
  }
  const names = Object.values(declared.legalName ?? {}).flatMap((name) => listOf(name))
  if (names.length === 0 || !organization) return 'not-comparable'
  // The same name is enough. Another one is not: it can be a translation, or a short form.
  return names.some((name) => normalizeName(name) === normalizeName(organization)) ? 'same' : 'not-comparable'
}
