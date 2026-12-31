# Kadu Creds

Credenciales digitales europeas para universidades: títulos y microcredenciales en el formato de Europass, que cualquiera puede
comprobar sin llamar a quien los emitió. Es una librería de TypeScript y un comando, `kaducreds`, con licencia libre.

> [!NOTE]
> El proyecto está empezando. Hoy **valida, sella y verifica** credenciales ya escritas. Crearlas a partir de los datos de un título y
> de las notas, con su diploma, es [lo siguiente](docs/development/requirements.md).

## Qué es una credencial digital europea

Es un fichero que la universidad entrega al estudiante. Dice qué ha aprendido, con qué evaluación y cuántos créditos, y lleva el
**sello electrónico** de la universidad, como un título en papel lleva firma y sello. El sello demuestra dos cosas: quién la emitió, y
que nadie ha cambiado una letra desde entonces.

El formato es común a toda la Unión Europea (*European Digital Credentials for Learning*). La
[Recomendación del Consejo de 2022](https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:32022H0627(02)) pide usarlo para las
microcredenciales, que son formaciones breves que se pueden ir sumando hasta completar un título.

```mermaid
flowchart LR
    U[Universidad] -->|genera y sella| C[(Credencial)]
    P[Prestador de confianza] -.->|certificado de sello| U
    C --> E[Estudiante]
    E -->|si quiere, la guarda| W[Cartera Europass]
    E -->|la envía| R[Empresa u otra universidad]
    R -->|comprueba el sello| V[Verificador]
    L[Listas de confianza europeas] -.-> V
```

La universidad sólo interviene al principio. Después, la credencial circula y se comprueba sin depender de ella.

## Probarlo

Con [Node.js](https://nodejs.org/) 24 o posterior, [pnpm](https://pnpm.io/installation) y un sello de prueba, que se crea solo:

```bash
git clone https://github.com/kadulabs/kaducreds.git && cd kaducreds
pnpm install

pnpm kaducreds test-seal
pnpm kaducreds sign examples/credential.jsonld --config test-seal/kaducreds.json
pnpm kaducreds verify examples/credential.sealed.jsonld --config test-seal/kaducreds.json
```

El último responde:

```text
✔ Credencial verificada: «Microcredencial Universitaria en Comunicar la ciencia en público»

  ✔ Formato       Cumple el modelo europeo.
  ✔ Sello         Es de «Universidad de Ejemplo» (VATES-Q0000000J), y nadie ha cambiado nada.
                  Sellada el 31 de diciembre de 2026, según un sello de tiempo de confianza.
  ✔ Emisor        La emite «Universidad de Ejemplo», que es quien la ha sellado.
  ✔ Vigencia      No caduca.
```

Cambia una letra de `examples/credential.sealed.jsonld` y vuelve a comprobarla. La Universidad de Ejemplo y sus estudiantes no existen.

## Qué hace

- **Valida** que una credencial cumple el modelo europeo (ELM v3), con las reglas que publica la Comisión Europea.
- **Sella** con el certificado de la universidad, esté en un fichero, en un token o un HSM, o en un prestador de firma remota. Antes
  comprueba que la credencial es válida y que quien la emite es quien la sella: después no se puede corregir.
- **Verifica** el sello, su fecha, si el certificado está revocado y si es de un prestador de las listas de confianza europeas.
- **Funciona sin servicios de por medio.** Los datos del estudiante no salen de la máquina donde se ejecuta.

## Lo que todavía no hace

- **No se ha probado con el sello real de una universidad.** Se ha probado con sellos de prueba, con la
  [librería oficial de firma](https://github.com/esig/dss) de la Comisión Europea, que acepta los nuestros y nosotros los suyos, y
  verificando una credencial real.
- **No anula credenciales.** Si se emite una por error, el formato permite decir dónde preguntar si sigue siendo válida, pero aquí falta
  hacerlo.
- **Las listas de confianza se descargan por HTTPS, pero no se comprueba su propia firma.**
  [Por qué](docs/development/architecture.md#las-listas-de-confianza).

## Relación con otras herramientas

La Comisión Europea tiene un [emisor web](https://europa.eu/europass/digital-credentials/issuer/), para crear credenciales a mano, y un
[visor](https://europa.eu/europass/digital-credentials/viewer/), para comprobarlas. En España, las universidades trabajan juntas en el
proyecto CertiDigital. Kadu Creds son las piezas para quien necesita automatizarlo o meterlo dentro de sus propias aplicaciones, y lo que
produce se puede usar con todo lo demás.

## Documentación

| | |
|---|---|
| [Sellar](docs/seal.md) | Conseguir el sello de la universidad, dónde guardar la clave y cómo configurarlo |
| [Comprobar](docs/verify.md) | Qué se comprueba, qué significa cada respuesta y cómo usarla desde otro programa |
| [La librería](docs/library.md) | Usarlo desde TypeScript o JavaScript |

## Cómo se hace

| | |
|---|---|
| [Requisitos](docs/development/requirements.md) | Qué tiene que hacer, y en qué orden |
| [Arquitectura](docs/development/architecture.md) | Las piezas, el formato del sello y las reglas del código |
| [Decisiones](docs/development/decisions.md) | Qué se ha elegido, por qué y qué se ha descartado |
| [Proceso](docs/development/process.md) | Quién hace qué. La mayor parte del código la escribe un agente, y decide una persona |
| [Cómo colaborar](CONTRIBUTING.md) | De la incidencia a la integración |

## Licencia

[Apache 2.0](LICENSE). Los ficheros de `packages/kaducreds/resources` son de la Comisión Europea y del W3C, y tienen
[las suyas](packages/kaducreds/resources/README.md).
