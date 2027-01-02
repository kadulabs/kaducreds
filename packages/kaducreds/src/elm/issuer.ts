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

/** `other-name`: the number is the same one, but it has the name of somebody else. */
export type IssuerComparison = 'same' | 'other-name' | 'different' | 'not-comparable'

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

/** One of them can have something else, such as its initials. But not so much that it is about another thing. */
function areAlike(one: string, other: string): boolean {
  const [short, long] = [normalizeName(one), normalizeName(other)].toSorted((a, b) => a.length - b.length)
  return long!.includes(short!) && short!.length * 2 >= long!.length
}

/** Two certificates of the same organisation, as when a seal is renewed. */
export function isSameOrganization(one: Certificate, other: Certificate): boolean {
  const [a, b] = [subjectOf(one), subjectOf(other)]
  if (a.organizationId && b.organizationId) {
    const forms = identifierForms(b.organizationId)
    return identifierForms(a.organizationId).some((form) => forms.includes(form))
  }
  return Boolean(
    a.organization && b.organization && normalizeName(a.organization) === normalizeName(b.organization),
  )
}

/**
 * If the organisation that a credential says that issues it is the one of the certificate that seals it. Without this,
 * any organisation with a seal could issue credentials in the name of another one, and the seal would be right.
 */
export function compareIssuer(issuer: unknown, certificate: Certificate): IssuerComparison {
  const declared = (issuer ?? {}) as Issuer
  const { organization, organizationId } = subjectOf(certificate)
  const names = Object.values(declared.legalName ?? {}).flatMap((name) => listOf(name))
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
    if (!matches) return 'different'
    // The number is of who has sealed it. Next to it, they could have written the name of another one.
    return names.length === 0 || !organization || names.some((name) => areAlike(name, organization))
      ? 'same'
      : 'other-name'
  }
  if (names.length === 0 || !organization) return 'not-comparable'
  // The same name is enough. Another one is not: it can be a translation, or a short form.
  return names.some((name) => normalizeName(name) === normalizeName(organization)) ? 'same' : 'not-comparable'
}
