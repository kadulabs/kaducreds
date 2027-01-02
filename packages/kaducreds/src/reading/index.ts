// What a credential says, for who shows it. Any credential of the European model, and not only the ones of Kadu Creds. It is
// apart because it also works in a browser: nothing here can use Node.js.

export { type Part, type PartKind, type ReadCredential, readDocument } from './document.ts'
export { resultOf, valuesOf, without, withoutDate } from './fields.ts'
export { type Formats, briefly, formatsOf } from './formats.ts'
export { type Thing } from './json.ts'
export { type Written, languagesOf } from './languages.ts'
export { type Diploma } from './pictures.ts'
export { capital, nameOfProperty, propertyNames } from './properties.ts'
export { type Field, type Value } from './reader.ts'
