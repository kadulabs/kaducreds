/** The columns of the grades that are not a mark. */
export const requiredColumns = ['id', 'givenName', 'familyName', 'unit', 'date'] as const
export const optionalColumns = ['email', 'entryProven'] as const
export type Column = (typeof requiredColumns)[number] | (typeof optionalColumns)[number]
export const reservedColumns: readonly string[] = [...requiredColumns, ...optionalColumns]
