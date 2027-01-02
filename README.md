# Kadu Creds

Credenciales digitales europeas para universidades: títulos y microcredenciales en el formato de Europass, que cualquiera puede
comprobar sin llamar a quien los emitió. Es una librería de TypeScript, un comando, `kaducreds`, y una página web para verlas, con licencia libre.

> [!NOTE]
> El proyecto está empezando: todavía no hay ninguna versión publicada.

## Qué es una credencial digital europea

Es un fichero que la universidad entrega al estudiante. Dice qué ha aprendido, con qué evaluación y cuántos créditos, y lleva el
**sello electrónico** de la universidad, como un título en papel lleva firma y sello. El sello demuestra dos cosas: quién la emitió, y
que nadie ha cambiado una letra desde entonces.

El formato es de la Comisión Europea y es común a toda la Unión: *European Digital Credentials for Learning*, o EDC. Ella lo define como
«[una versión digital verificable de una credencial expedida por una organización a un alumno para documentar su
aprendizaje](https://europass.europa.eu/es/european-digital-credentials-learning)». Sirve para un título, un curso o un certificado de
asistencia, y sobre todo para las **microcredenciales**: formaciones breves, que se pueden ir sumando hasta completar un título. La
[Recomendación del Consejo de 2022](https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:32022H0627(02)) sobre microcredenciales
cuenta con este formato para demostrar que son auténticas.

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

## Quién lo usa ya

En España, 23 universidades han construido juntas [CertiDigital](https://certidigital.es/), una plataforma para emitir estas credenciales.
[La coordinan](https://unidigital.um.es/wp-content/uploads/2021/12/Ficha-Anexo-II_CertiDigital_UC3M-final.pdf) la Carlos III de Madrid,
Castilla-La Mancha, Granada, Murcia, Oviedo y la Rovira i Virgili, y entre las demás están la Complutense, la Autónoma de Madrid,
Salamanca, la Universitat de València, la Politècnica de València y la del País Vasco. Está
[en producción desde abril de 2026](https://certidigital.es/2026/04/13/certidigital-ya-es-una-realidad-culminamos-con-exito-la-puesta-en-produccion-del-sistema/).

Algunas cuentan lo que ya han emitido:

| Universidad | Qué emite |
|---|---|
| [Zaragoza](https://microcredenciales.unizar.es/noticia/la-universidad-de-zaragoza-lidera-en-espana-la-emision-de-microcredenciales-digitales) | Más de 4.500 microcredenciales en 2024 |
| [Pablo de Olavide](https://www.upo.es/formacionpermanente/certificacion-digital-europass/) | Todas sus microcredenciales |
| [Alcalá](https://certidigital.es/2024/04/12/la-universidad-de-alcala-una-de-las-pioneras-en-la-certificacion-de-masteres-universitarios-mediante-credenciales-digitales/) | Las de un máster universitario, como prueba piloto, en 2024 |
| [Murcia](https://www.um.es/web/atica/-/noticias/certidigital-credencial-digital) | La primera hecha con CertiDigital en un entorno real, en unas jornadas de diciembre de 2024 |

## Qué es cada cosa

Hay varias herramientas para lo mismo, y es fácil confundirlas. Todas usan el mismo formato: cambia quién las ofrece y para qué sirven.

| | De quién es | Qué es |
|---|---|---|
| [Emisor de Europass](https://europa.eu/europass/digital-credentials/issuer/) | Comisión Europea | Una página web para crear credenciales a mano, rellenando formularios, y también para sellarlas y enviarlas |
| [Visor de Europass](https://europa.eu/europass/digital-credentials/viewer/) | Comisión Europea | Una página web para abrir una credencial y comprobar si es auténtica. Es la comprobación oficial |
| [Cartera Europass](https://europass.europa.eu/es/european-digital-credentials-learning) | Comisión Europea | El sitio donde cada estudiante guarda las suyas, y desde donde las comparte |
| [CertiDigital](https://certidigital.es/) | Universidades españolas | Una plataforma común: parte del emisor de Europass y le añade usuarios, permisos, [una cartera propia](https://certidigital.uca.es/wp-content/uploads/2024/05/3.-Manual-de-Wallet.pdf) y conexión con los programas de cada universidad |
| **Kadu Creds** | Kadu Labs, con licencia libre | Una librería y un comando para hacerlo desde programas propios, y [un visor](docs/viewer.md) que cada universidad pone en su web. No es un servicio, y no depende de las anteriores |

Cuál usar depende de lo que necesites:

- **Ver cómo es una credencial, o emitirlas sin programar nada:** el emisor de Europass. Cualquiera puede preparar plantillas con él. Para
  emitir de verdad [pide un sello electrónico](https://europass.europa.eu/en/how-issue-european-digital-credentials-learning) y un programa
  que sólo funciona en Windows.
- **Saber si es auténtica una que te han enviado:** el visor de Europass, o el de la universidad que tenga uno.
- **Un servicio ya montado para una universidad española:** CertiDigital.
- **Emitirlas o comprobarlas desde tus propios programas y en tus máquinas,** por ejemplo al cerrar las actas de un curso: Kadu Creds.

## Probarlo

Con [Node.js](https://nodejs.org/) 24 o posterior y [pnpm](https://pnpm.io/installation). El título, las notas y la universidad del ejemplo
son inventados, y el sello es de prueba y se crea solo:

```bash
git clone https://github.com/kadulabs/kaducreds.git && cd kaducreds
pnpm install

pnpm kaducreds issue examples/programme.json examples/grades.csv --config examples/kaducreds.json
pnpm kaducreds test-seal
pnpm kaducreds sign credentials/*.jsonld --config test-seal/kaducreds.json
pnpm kaducreds verify credentials/0002-COM.sealed.jsonld --config test-seal/kaducreds.json
```

Los datos del título están en `examples/programme.json`. Salen de [un documento de Word](examples/programme.docx), y se pueden sacar otra vez con
`pnpm kaducreds import examples/programme.docx --output titulo.json`.

La carpeta `credentials` tiene ahora seis credenciales, cada una con su diploma en PDF. La última orden comprueba la del título completo:

```text
✔ Credencial verificada: «Comunicación de la ciencia»

  ✔ Formato       Cumple el modelo europeo.
  ✔ Sello         Es de «Universidad de Ejemplo» (VATES-Q0000000J), y nadie ha cambiado nada.
                  Sellada el 31 de diciembre de 2026, según un sello de tiempo de confianza.
                  Se confía en «AUTORIDAD DE PRUEBA (SIN VALOR)» porque lo dice tu configuración, no porque esté en las listas europeas.
                  Nivel LTA.
  ✔ Emisor        La emite «Universidad de Ejemplo», que es quien la ha sellado.
  ✔ Vigencia      No caduca.
  · Anulación     No dice dónde preguntar si la han anulado.
  · Acreditación  Dice que tiene «Sistema interno de garantía de calidad». No se comprueba.
```

Cambia una letra de `credentials/0002-COM.sealed.jsonld` y vuelve a comprobarla. Ésta es la portada de su diploma, que lleva el nombre, los colores y
el logotipo de cada universidad, y que puede ser [otra](docs/cover.md):

![Diploma de la Universidad de Ejemplo: certifica que Inés Muestra Ejemplo ha superado el título de experto en Comunicación de la ciencia, de 12 créditos](docs/images/diploma.png)

Para verla como la verá quien la reciba, abre con [el visor](docs/viewer.md) la misma credencial:

```bash
pnpm viewer --config test-seal/kaducreds.json    # en http://127.0.0.1:8080
```

![El visor, con la credencial: es auténtica, nadie la ha cambiado, la emitió la Universidad de Ejemplo y sigue vigente](docs/images/viewer.png)

## Qué hace

- **Lee** los datos de un título de [un documento de Word](docs/issue.md#en-word), escrito por quien lo dirige o lo gestiona, o de un fichero JSON.
- **Genera** las credenciales de una promoción con los datos de un título y las notas de sus actas: una por microcredencial superada y otra
  por el título, enlazadas, en castellano y en inglés, y con el diploma en imagen y en PDF. También la de una
  [microcredencial suelta](docs/issue.md#una-microcredencial-suelta). Antes dice todo lo que está mal en esos datos, con su línea.
- **Completa** las que escribes tú o [tu propio programa](docs/own-credentials.md), como un certificado de asistencia: les pone el diploma y todo lo que exige el
  formato y no depende de lo que acreditan. Si son muchas iguales, basta con [un modelo y una tabla](docs/own-credentials.md#muchas-iguales).
- **Dibuja** el diploma con el nombre, los colores y el logotipo de la universidad. La portada puede ser [la de serie, una de las de ejemplo o la vuestra](docs/cover.md), en HTML y
  CSS. Antes de generar nada comprueba que todos los nombres caben.
- **Valida** que una credencial cumple el modelo europeo (ELM v3), con las reglas que publica la Comisión Europea.
- **Sella** con el certificado de la universidad, esté en un fichero, en un token o un HSM, o en un prestador de firma remota. Antes
  comprueba que la credencial es válida y que quien la emite es quien la sella: después no se puede corregir.
- **Entrega** cada credencial en la cartera Europass del estudiante, que recibe un aviso. Lo que ya está entregado no se envía dos veces.
- **Verifica** el sello, su fecha, si el certificado está revocado, si es de un prestador de las listas de confianza europeas y si la credencial está
  anulada.
- **Anula** una que se emitió por error, aunque ya esté entregada, con [una lista](docs/revoke.md) que la universidad publica en su web. Hay que
  decidirlo antes de emitir la primera.
- **Las enseña** en [una página web](docs/viewer.md) con la imagen de la universidad, donde cualquiera abre una credencial, la lee y ve si es auténtica.
- **Funciona sin servicios de por medio.** Los datos del estudiante no salen de la máquina donde se ejecuta, salvo que se entreguen en su cartera.

## Lo que todavía no hace

- **Las credenciales anuladas no las ve todo el mundo.** El visor de Europass todavía no mira si lo están.
- **Las listas de confianza se descargan por HTTPS, pero no se comprueba su propia firma.**
  [Por qué](docs/development/architecture.md#las-listas-de-confianza).

## Qué hay en este repositorio

Cada proyecto tiene su carpeta en `packages`. En la raíz sólo está lo que comparten.

| Carpeta | Qué es |
|---|---|
| [`packages/kaducreds`](packages/kaducreds) | La librería y el comando |
| [`packages/viewer`](packages/viewer) | La página web para ver y comprobar credenciales, con la imagen de cada universidad |
| [`examples`](examples) | Una universidad, un título y una microcredencial inventados, con sus notas, para probar, la plantilla de Word y un certificado de asistencia escrito a mano, también con huecos y su tabla, y [portadas](examples/covers) de varios estilos |
| [`docs`](docs) | La documentación |

## Documentación

| | |
|---|---|
| [Generar credenciales](docs/issue.md) | Los datos del título, las notas, la imagen de la universidad y el diploma |
| [La portada de la credencial](docs/cover.md) | Las de ejemplo, cómo hacer la vuestra, qué datos se le pueden pedir y cómo ver el resultado |
| [Credenciales propias](docs/own-credentials.md) | Emitir algo que no es un título ni una microcredencial, desde lo mínimo que hay que escribir |
| [Sellar](docs/seal.md) | Conseguir el sello de la universidad, dónde guardar la clave y cómo configurarlo |
| [Entregar](docs/deliver.md) | La cartera Europass de cada estudiante, qué recibe y qué tiene que decidir la universidad |
| [Anular](docs/revoke.md) | Decir que una credencial ya no vale, qué hay que preparar antes y qué fichero hay que guardar |
| [Comprobar](docs/verify.md) | Qué se comprueba, qué significa cada respuesta y cómo usarla desde otro programa |
| [El visor](docs/viewer.md) | La página web donde cualquiera abre una credencial: qué se ve, cómo ponerla en un servidor y qué hace con los datos |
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

[Apache 2.0](LICENSE). Los ficheros de otros que hay en `packages/kaducreds/resources` (de la Comisión Europea y del W3C, y las letras del
diploma) tienen [la suya](packages/kaducreds/resources/README.md), y la letra del visor, [también](packages/viewer/src/web/fonts/OFL.txt).
