# Cómo colaborar

Gracias por acercarte a Kadu Creds. Una incidencia que cuenta qué falta, o qué está mal, ya es una colaboración.

> [!WARNING]
> No adjuntes nunca una credencial real ni la clave de un sello: tienen datos personales, o permiten emitir títulos falsos. Si no puedes
> repetir el problema con `examples/credential.jsonld`, cuéntalo con palabras.

## Preparar el equipo

Hacen falta Git, [Node.js](https://nodejs.org/) 24 o posterior, [pnpm](https://pnpm.io/installation) y OpenSSL:

```bash
pnpm install
pnpm check               # estilo, tipos, licencias y pruebas: menos de un minuto
pnpm format              # corrige el estilo
pnpm kaducreds --help    # el comando, sin compilar nada
```

Las pruebas con programas de otros necesitan [Docker](https://docs.docker.com/engine/install/), y unos minutos la primera vez:

```bash
pnpm test:interop
```

Las del visor necesitan tres navegadores, que se descargan la primera vez:

```bash
pnpm exec playwright install chromium firefox webkit
pnpm test:e2e                                       # en todos
pnpm test:e2e --project computer --project phone    # sólo en Chromium
```

Para cambiar la página y verla al momento, el servidor en una ventana y `pnpm --filter @kaducreds/viewer dev` en otra.

Para el resto de comprobaciones hace falta además [uv](https://docs.astral.sh/uv/):

```bash
uvx pre-commit install   # las comprobaciones de cada commit
scripts/check.sh         # las comprobaciones de la integración continua que no necesitan código
```

## El idioma

Todo lo que se lee está en castellano: la documentación, las incidencias, los cambios, las especificaciones y lo que dice el comando. En
inglés está lo técnico: el código, sus comentarios y los nombres de ficheros, ramas, órdenes y opciones.

## El proceso

1. **Incidencia.** Se entiende sin ninguna conversación previa. Si hay especificación, sólo el motivo, en dos frases, y un enlace:
   los detalles están en el repositorio y la discusión, en la incidencia. Si no la hay, también qué falta.
2. **Rama**, corta y desde `main`: `<incidencia>-<cambio>`.
3. **Especificación**, si cambia el comportamiento, en `openspec/changes/<cambio>/`: por qué, con hechos; qué cambia y qué no; qué
   se ha descartado, y cómo saber que está terminado. Un cambio grande lleva además un `design.md`.
4. **Primero la prueba.** Se ve fallar, y después se escriben el código y la documentación. Si hay varios pasos, un commit por
   cada uno, que pasa las pruebas de lo que toca. Todos van en el mismo cambio (*pull request*), y lo independiente, en otro.
5. **Pull request.** Su título sigue [Conventional Commits](https://www.conventionalcommits.org/es), porque acaba siendo el mensaje
   del commit y la línea de las notas de la versión. Su descripción lleva `Closes #N`. Si hay que hacer algo para actualizar,
   termina con `BREAKING CHANGE: qué cambia y qué hay que hacer`.
6. **Integración.** Sola, cuando pasan las comprobaciones.

| Tipo | Para qué |
|---|---|
| `feat` | Un comportamiento nuevo |
| `fix` | Corregir un comportamiento |
| `perf`, `refactor` | El mismo comportamiento, con mejor código |
| `docs`, `test`, `ci`, `build`, `chore`, `revert` | Lo demás |

`chore`, `ci`, `docs`, `revert` y `test` no necesitan especificación.

Las especificaciones conservan en inglés las palabras que reconoce la herramienta: los títulos `Requirement` y `Scenario`, los
pasos `GIVEN`, `WHEN` y `THEN`, y `MUST` junto a la obligación.

### Un ejemplo

```bash
git switch --create 42-ask-for-the-status
npx @fission-ai/openspec@2.4.2 new change ask-for-the-status
# se escriben proposal.md, specs/ y tasks.md en openspec/changes/ask-for-the-status/
npx @fission-ai/openspec@2.4.2 validate --all --strict
# la prueba que falla, el código y la documentación
npx @fission-ai/openspec@2.4.2 archive ask-for-the-status --yes   # y se escribe el Purpose, si la capacidad es nueva
npx @fission-ai/openspec@2.4.2 validate --all --strict
git add --all && git commit --message "feat: preguntar si una credencial está anulada"
git push --set-upstream origin HEAD
gh pr create --title "feat: preguntar si una credencial está anulada" \
  --body "Al verificar una credencial se pregunta a quien la emitió si la ha anulado. Closes #42"
gh pr merge --auto --squash
```

## La licencia de lo que aportas

Lo que aportas tiene la licencia del proyecto, [Apache 2.0](LICENSE), como dice su apartado 5. No hay que firmar nada.
