import { readFile } from 'node:fs/promises'
import { Readable } from 'node:stream'
import jsonld from 'jsonld'
import type { RemoteDocument } from 'jsonld/jsonld-spec.js'
import { Parser, Store } from 'n3'
import SHACLValidator from 'rdf-validate-shacl'
import { RdfXmlParser } from 'rdfxml-streaming-parser'
import { reasonOf } from '../errors.ts'

/** Something of a credential that the European model does not accept. */
export interface Problem {
  /** The property, as it is in the credential. */
  property: string | undefined
  /** The part of the credential in which it is. */
  node: string | undefined
  /** What that part is, such as `LearningActivity`, and how it is called. */
  type?: string | undefined
  title?: string | undefined
  /** Which rule it breaks: one of SHACL, such as `MinCount`, or what JSON-LD does not understand. */
  rule?: string | undefined
  /** What is not understood. */
  value?: string | undefined
  /** As the library that has found it says it. */
  message: string
}

export interface Validation {
  valid: boolean
  problems: Problem[]
}

const resource = (name: string): Promise<string> =>
  readFile(new URL(`../../resources/${name}`, import.meta.url), 'utf8')

const CONTEXT_VC = 'https://www.w3.org/2018/credentials/v1'
const CONTEXT_EDC = 'http://data.europa.eu/snb/model/context/edc-ap'
/** Only in the ones that say where to ask if they have been revoked: the European model does not have those words. */
export const STATUS_CONTEXT = 'https://www.w3.org/ns/credentials/status/v1'
export const contextUrls: readonly string[] = [CONTEXT_VC, CONTEXT_EDC]
/** Without the network: the address of the Commission is sometimes out of service, and a validation cannot depend on it. */
const CONTEXTS: Record<string, string> = {
  [CONTEXT_VC]: 'vc-v1.jsonld',
  [CONTEXT_EDC]: 'edc-ap-context.jsonld',
  [STATUS_CONTEXT]: 'status-v1.jsonld',
}

async function documentLoader(url: string): Promise<RemoteDocument> {
  const name = CONTEXTS[url]
  if (!name) throw new Error(`@context: ${url}`)
  return { documentUrl: url, document: JSON.parse(await resource(name)) }
}

/** The official rules (SHACL). The first file is the general one, and the second one adds the controlled vocabularies. */
const SHAPES = ['edc-generic-no-cv.rdf', 'edc-generic-full.rdf']
/** The second file asks for the first one by its address, and it is already here. */
const IMPORTS = 'http://www.w3.org/2002/07/owl#imports'

let validator: Promise<SHACLValidator> | undefined

async function loadValidator(): Promise<SHACLValidator> {
  const shapes = new Store()
  for (const name of SHAPES) {
    const parser = Readable.from([await resource(name)]).pipe(new RdfXmlParser())
    for await (const quad of parser) if (quad.predicate.value !== IMPORTS) shapes.addQuad(quad)
  }
  return new SHACLValidator(shapes)
}

const TYPE = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type'
const TITLE = 'http://purl.org/dc/terms/title'
const lastPart = (iri: string | undefined): string | undefined => iri?.replace(/^.*[/#]/, '')

/**
 * Check a credential against the rules that the European Commission publishes for its own issuer (the profile
 * `edc-generic-full` of ELM v3).
 */
export async function validateCredential(credential: object): Promise<Validation> {
  let quads: string
  try {
    // With `safe`, a property that is not in the model fails. Without it, it would disappear in silence.
    const options = { format: 'application/n-quads', documentLoader, safe: true } as const
    quads = (await jsonld.toRDF(credential as jsonld.JsonLdDocument, options)) as unknown as string
  } catch (error) {
    return { valid: false, problems: [explain(error)] }
  }
  const data = new Store(new Parser({ format: 'N-Quads' }).parse(quads))
  // Without anything that the rules know, they would find nothing wrong.
  if (data.size === 0)
    return { valid: false, problems: [{ property: undefined, node: undefined, message: '∅' }] }

  validator ??= loadValidator()
  const report = await (await validator).validate(data)
  const said = (node: object | null | undefined, property: string): string | undefined =>
    node ? data.getObjects(node as never, property, null)[0]?.value : undefined
  const problems = report.results.map((result) => ({
    property: lastPart(result.path?.value),
    node: result.focusNode?.value,
    type: lastPart(said(result.focusNode, TYPE)),
    title: said(result.focusNode, TITLE),
    rule: lastPart(result.sourceConstraintComponent?.value)?.replace('ConstraintComponent', ''),
    message:
      result.message.map(({ value }) => value).join(' ') ||
      (lastPart(result.sourceConstraintComponent?.value) ?? ''),
  }))
  return { valid: report.conforms, problems }
}

interface SafeModeError {
  details?: {
    event?: { code?: string; message?: string; details?: Record<string, unknown> }
    /** Of the context that could not be read. */
    url?: string
  }
}

/** The library only says that something is not safe, and hides which property it is. */
function explain(error: unknown): Problem {
  const { event, url } = (error as SafeModeError).details ?? {}
  if (!event && url)
    return {
      property: '@context',
      node: undefined,
      rule: 'unknown context',
      value: url,
      message: reasonOf(error),
    }
  const { property, term, value, iri, type, object } = event?.details ?? {}
  const name = property ?? term
  const what = name ?? value ?? iri ?? type ?? object
  const text = typeof what === 'string' || what === undefined ? what : JSON.stringify(what)
  const message = event?.message ?? reasonOf(error)
  return {
    property: typeof name === 'string' ? name : undefined,
    node: undefined,
    rule: event?.code,
    value: text,
    message: text === undefined ? message : `${message} (${text})`,
  }
}
