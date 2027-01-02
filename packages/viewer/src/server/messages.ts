// What the server says to who starts it. In Spanish, as in all the project.

export const messages = {
  ready: (url: string, config: string | undefined) =>
    `El visor está en ${url}${config === undefined ? '\nNo lleva la imagen de ninguna universidad. Para ponerla: --config kaducreds.json' : ''}`,
  notBuilt: () => 'Falta compilar la página: pnpm --filter @kaducreds/viewer build',
  portTaken: (port: number) => `El puerto ${port} está ocupado. Elige otro con --port.`,
  listsFailed: (reason: string) =>
    `No se han podido descargar las listas de confianza europeas. Se volverá a intentar cuando hagan falta. ${reason}`,
  threadFailed: (trace: string) =>
    `Ha fallado la comprobación de un fichero, y se ha seguido con los demás. De él no se guarda nada. ${trace}`,
}
