# Instrucciones para los agentes que programan

Con Kadu Creds, una universidad emite títulos y microcredenciales en el formato digital europeo, y cualquiera los comprueba.

Lee [los requisitos](docs/development/requirements.md) y [la arquitectura](docs/development/architecture.md) antes de proponer un
cambio. El proceso está en [CONTRIBUTING.md](CONTRIBUTING.md), y cómo se reparte el trabajo con la persona responsable, en
[docs/development/process.md](docs/development/process.md).

## Reglas que no se rompen

- **En castellano, todo lo que se lee:** documentación, incidencias, *pull requests*, commits, especificaciones y lo que dice el
  comando. **En inglés, lo técnico:** código, comentarios, y nombres de ficheros, ramas, órdenes y opciones. Los textos van en
  `messages.ts`, `cli/texts.ts` y, los del visor, `web/words`, nunca sueltos en el código. El visor habla además inglés.
- **Para cualquier universidad.** Ninguna referencia a una concreta, ni a sus personas, máquinas o títulos. En los ejemplos, la
  Universidad de Ejemplo, personas inventadas y `example.org`. Si falla la comprobación de contenido, quita el texto y no intentes
  adivinar el término. La excepción es el contexto del README: qué universidades usan ya el formato europeo, con el enlace a donde lo
  cuentan ellas, y sin decir más de lo que dicen.
- **Ninguna credencial real** en el repositorio ni en una incidencia: tiene datos personales.
- **Ninguna clave**, tampoco las de prueba: se crean al ejecutar. La contraseña y el PIN sólo se leen de variables de entorno.
- **Lo que no se ha podido comprobar no está bien.** Al verificar, se dice que no se sabe. Cada comprobación de seguridad tiene una prueba
  que falla si se quita.
- **Nada se publica, se borra ni se paga** sin la persona responsable. Integrar un cambio no es publicar.
- **La lista de bibliotecas está cerrada.** Añadir una es una decisión, con su motivo y su licencia.

## Cómo se trabaja

- Escribe primero la prueba, y comprueba que falla por lo que tiene que fallar.
- Escribe para quien no ha leído tu conversación con la persona responsable. Los motivos, las medidas y lo descartado van en la
  especificación, y la incidencia la enlaza. Sin especificación, la incidencia se entiende sola.
- Un *pull request* por cambio, con un commit por paso. Lo independiente va en otro.
- Commits y *pull requests* sin `Generated with`, `Co-Authored-By` ni la dirección de la sesión: su autor ya dice que es un bot.
- Consulta la norma y la documentación de la versión fijada de cada biblioteca, y no la memoria.
- Fija las versiones: las imágenes por su resumen (*digest*) y las acciones de GitHub por su commit.

## Poca actividad en GitHub

- Tres o cuatro *pull requests* al día, con los cambios agrupados, y una sola sesión escribiendo en este repositorio.
- No preguntes en bucle si han acabado las comprobaciones. Si GitHub avisa de un límite, para y díselo a la persona responsable.

## Comandos

```bash
export GH_TOKEN=$(scripts/github_app.sh token kadulabs/kaducreds)   # la sesión del agente en GitHub, cada hora
pnpm check                # estilo, tipos, licencias y pruebas
pnpm test:interop         # con la librería oficial de la Comisión y un HSM simulado, en Docker
pnpm test:e2e             # el visor, en un navegador
pnpm viewer               # el visor, en http://127.0.0.1:8080
pnpm kaducreds --help     # el comando, sin compilar
scripts/check.sh          # las comprobaciones que no necesitan código
```
