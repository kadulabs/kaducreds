# Arquitectura

Las piezas, el formato del sello y las reglas del código. El motivo de cada elección está en [las decisiones](decisions.md), y lo que tiene
que hacer, en [los requisitos](requirements.md).

## Vista general

Cada proyecto es un paquete, con su carpeta en `packages`, y en la raíz sólo está lo que comparten. Hay dos: `kaducreds`, con la librería y el
comando, y [el visor](#el-visor), `viewer`, que comprueba las credenciales con la librería.

El comando no hace nada que no haga la librería: lee ficheros, la llama y lo cuenta.

```mermaid
flowchart TB
    VIEWER["viewer: la página web"] --> VERIFY
    CLI["cli: el comando"] --> ISSUE["issue: generar credenciales"]
    CLI --> WORD["word: el título, de un Word"]
    CLI --> SIGN["sign: sellar una credencial"]
    CLI --> PREPARE["prepare: completar las de otro programa"]
    CLI --> TEMPLATE["template: un modelo con huecos y su tabla"]
    TEMPLATE --> PREPARE
    TEMPLATE --> DATA
    PREPARE --> DIPLOMA
    PREPARE --> STATUS
    CLI --> DESIGN
    DIPLOMA --> DESIGN["design: la primera página de cada universidad"]
    DIPLOMA --> READING["reading: lo que dice cualquier credencial"]
    VIEWER --> READING
    WORD --> PROGRAMME
    ISSUE --> PROGRAMME["programme: el título y las notas"]
    ISSUE --> DIPLOMA["diploma: la imagen y el PDF"]
    ISSUE --> ELM
    PROGRAMME --> DATA["data: leer datos y decir qué está mal"]
    PROGRAMME --> ESCO["esco: las capacidades y las ocupaciones europeas"]
    CLI --> VERIFY["verify: comprobarla"]
    CLI --> WALLET["wallet: dejarla en una cartera"]
    WALLET --> VERIFY
    VERIFY --> STATUS["status: las anuladas"]
    CLI --> STATUS
    SIGN --> ELM["elm: el modelo europeo"]
    VERIFY --> ELM
    SIGN --> KEYS["keys: la clave, donde esté"]
    SIGN --> SEAL["seal: el sello JAdES"]
    VERIFY --> SEAL
    VERIFY --> TRUST["trust: en quién se confía"]
    TEST["test-seal: autoridad de prueba"] --> KEYS
```

| Directorio | Qué hay |
|---|---|
| `packages/kaducreds/src/data` | Leer un fichero de datos y decir todo lo que está mal, con su línea |
| `packages/kaducreds/src/programme` | Los datos de un título, las notas y qué ha superado cada estudiante |
| `packages/kaducreds/src/word` | Los mismos datos de un título, de un documento de Word |
| `packages/kaducreds/src/esco.ts` | ESCO entero: descargarlo una vez, guardar la copia y buscar en ella |
| `packages/kaducreds/src/issue` | De esos datos, a la credencial en el modelo europeo |
| `packages/kaducreds/src/diploma` | El diploma: `content.ts` lo lee de una credencial generada aquí y `content-of-any.ts`, de cualquier otra; `draw.ts` lo dibuja, con la portada de serie (`usual-cover.ts`) y las demás páginas (`detail-pages.ts`), y `render.ts` lo guarda en imagen y en PDF |
| `packages/kaducreds/src/cover` | La portada que pone una universidad: `markup.ts` escribe los datos en el HTML, `cover.ts` lo coloca y lo dibuja, `places.ts` mira si algo no cabe o se tapa y `preview.ts` enseña cómo va a quedar |
| `packages/kaducreds/src/prepare.ts` | Ponerle a una credencial de otro programa lo que le falta para sellarla |
| `packages/kaducreds/src/template` | De una credencial con huecos y una tabla, a una credencial por fila |
| `packages/kaducreds/src/reading` | De una credencial a las partes, los campos y los valores que se enseñan, en un idioma. Lo usan el diploma y el visor |
| `packages/kaducreds/src/elm` | Leer una credencial, validarla y saber quién dice que la emite |
| `packages/kaducreds/src/seal` | El sello: `jades.ts` lo escribe y lo lee; `timestamp.ts` pide y comprueba sellos de tiempo, y `revocation.ts`, si un certificado está revocado |
| `packages/kaducreds/src/keys` | Las claves. Todas son un `SealKey`, así que quien sella no sabe dónde está |
| `packages/kaducreds/src/trust` | Las listas europeas y el camino de un certificado hasta alguien de confianza |
| `packages/kaducreds/src/status` | Las anuladas: `register.ts` apunta qué sitio tiene cada credencial, `list.ts` sella la lista y `check.ts` la mira al verificar |
| `packages/kaducreds/src/test-seal` | Una autoridad y sus servicios, para probar. También son el apoyo de las pruebas |
| `packages/kaducreds/src/wallet.ts` | Dejar una credencial en la cartera Europass |
| `packages/kaducreds/src/cli` | El comando y lo que dice |
| `packages/kaducreds/resources` | Las reglas, los contextos y los vocabularios europeos, y las letras del diploma, que son [de otros](../../packages/kaducreds/resources/README.md); y el esquema de los datos de un título |
| `packages/viewer/src/server` | El servidor del visor: sirve la página y comprueba las credenciales |
| `packages/viewer/src/web` | La página, con React. Lo que dice está en `words` |
| `examples` | Una universidad, un título y una microcredencial suelta inventados, con sus notas; una credencial ya hecha, otra escrita a mano con lo mínimo, la misma con huecos y su tabla, la plantilla de Word y, en `covers`, portadas de varios estilos |
| `tests/interop` | Las pruebas con programas de otros, y la de la imagen Docker del visor |
| `e2e` | Las pruebas del visor en un navegador |

## Generar

El título se escribe en Word o en JSON y las notas, en CSV. Los formatos están en [la guía](../issue.md). Primero se comprueba todo, y sólo si no hay ningún error
se genera algo.

- **Los tipos, lo que se comprueba y el esquema para los editores son lo mismo**: `programme/schema.ts`. Si cambia, una prueba pide volver a
  escribir `resources/programme.schema.json`.
- **La línea de cada error la busca `data/json-lines.ts`**, porque ninguna biblioteca de las que se usan la da.
- **Un error no lleva datos del estudiante**, sólo la línea.
- **Un título es opcional.** Sin nada suyo, las microcredenciales son sueltas; con algo, no puede faltar lo demás. Lo dice el esquema, con
  `dependentRequired`, y así lo saben también los editores.
- **Las notas son enteros**, en centésimas, y los pesos suman 100: la media es exacta. Se redondea a una décima, y ésa es la que se compara.

### ESCO

`esco.ts` descarga la clasificación de la [API de la Comisión](https://ec.europa.eu/esco/api/doc/esco_api_doc.html): 17.000 nombres, de mil en mil. Lo que no se ve en
su documentación, y que tiene su prueba:

- **Sin `selectedVersion` contesta con la versión 1.0**, aunque la vigente sea otra. Una versión nueva se pone en `ESCO_VERSION`.
- **`offset` es el número de página** en la búsqueda, y no cuántos se saltan.
- **Con menos conceptos de los que dice tener, no se guarda nada.** Con media copia, la otra media parecería mal escrita.

Leer el título no espera a la red: `readProgramme` recibe ESCO ya abierto. Para no descargarlo sin necesidad, el comando lee primero el título con uno vacío,
que sólo apunta si alguien pregunta (`cli/esco.ts`).

### De Word a los datos

Un `.docx` es un ZIP con ficheros XML. `word/zip.ts` lo abre, `word/tables.ts` saca sus tablas y `word/read-word.ts` las convierte en los datos del
título, que pasan por las mismas comprobaciones que los de un JSON.

- **`word/template.ts` es la única lista de tablas y rótulos.** De ella salen lo que se lee, los nombres que dicen los errores, y la plantilla y el
  ejemplo, que escribe `node scripts/write_word_template.ts`. Una prueba avisa si no están al día.
- **Lo que no se entiende es un error, y no un hueco.** Un rótulo desconocido dentro de una tabla de la plantilla también: seguramente está mal
  escrito, y su dato se perdería.
- **Las comprobaciones no saben de dónde vienen los datos.** Cada lector les dice cómo nombrar un sitio (`Source`, en `data/read-json.ts`): con
  su línea, o con su tabla y su fila.
- **Un documento puede venir de cualquiera.** Lo que ocupa al descomprimirse tiene un límite, y el lector de XML no admite entidades definidas en el
  documento, que es como se abren otros ficheros desde uno.

### La credencial

La credencial sigue el modelo europeo (ELM v3), y su forma está dibujada en `issue/build-credential.ts`. Tres cosas que no se ven en el modelo:

- **Lo que es igual para todos tiene un identificador fijo**, que sale del NIF de la universidad y de los códigos. El logro de un estudiante
  también: así es el mismo en la microcredencial de diciembre y en el título de julio.
- **Un día empieza a las cero horas de donde está la universidad.** Con la hora de otro sitio, en la credencial sería el día anterior.
- **Los conceptos europeos** (modalidad, nivel, áreas de estudio…) se citan por su dirección. Están en `resources/vocabularies.json`, que escribe
  `node scripts/update_vocabularies.ts`.

El diploma se dibuja leyendo la credencial, y no los datos: así no puede decir otra cosa. El mismo dibujo se guarda en PNG, dentro de la credencial, y
en PDF. El PNG lleva una paleta de 256 colores y ocupa menos de la mitad.

### La portada y las demás páginas

La portada de serie está en `diploma/usual-cover.ts`, y las demás páginas, en `diploma/detail-pages.ts`. De la universidad sólo saben los dos colores, el nombre y el logotipo, así que
valen detrás de cualquier portada, también de una vertical.

Una portada propia es un HTML con huecos, que [Takumi](https://takumi.kane.tw) coloca y dibuja. Cómo se escribe está en [la guía](../cover.md). Lo que no se ve en ella:

- **Los nombres de los datos son un contrato.** Están en `cover/values.ts`, y quitar uno rompe las portadas que ya existen.
- **Nada sale a la red.** Takumi pide cada fichero a una función de aquí, que sólo lee los de la carpeta de la portada.
- **Se miden los textos, y no la imagen.** Takumi dice dónde ha puesto cada línea y cuánto mide su caja, pero no el espacio interior de la caja: por eso hay un margen
  (`slack`, en `places.ts`). Un texto dentro de un SVG es un dibujo, y no se mira.
- **Un error no dice el texto si no está escrito en la portada.** Dice el nombre del dato.
- **En el PDF, la portada es la imagen, a 300 puntos por pulgada**, con el texto debajo para que se pueda seleccionar.
- **Con 256 colores se ve igual, o no.** Si no, como con una fotografía, la imagen se guarda en JPEG.

Para añadir un idioma hacen falta sus textos en `issue/words.ts` y `diploma/words.ts`, y los nombres de los conceptos.

### Las de otro programa

`prepare.ts` completa una credencial que no ha salido de aquí. Lo que se pone es lo que exige el modelo y no depende de lo que acredita, y sólo si no está. Si no
falta nada devuelve la misma, y por eso `sign` puede llamarlo siempre. El orden importa: el diploma se dibuja al final, porque dice las fechas.

Una palabra de un vocabulario europeo se pone como la credencial ya la escribe. En el grafo son la misma cosa, y con dos nombres en un idioma, como «Español» y
«español», no es válida.

`template` pone los datos de una tabla en los huecos de un modelo:

- **Se llenan cuando el JSON ya está leído**, así que lo que hay en una celda siempre es un texto.
- **Lo que era de otra credencial se quita al leer el modelo**, y no al llenarlo: así no depende de que alguien se acuerde. Los identificadores `urn:` de lo que
  cambia son nuevos en cada credencial, también donde se citan.
- **Todas se validan antes de dibujar ninguna**, con una imagen vacía: dibujar es lo que más tarda, y no puede estar mal.

`reading` convierte cualquier credencial en partes, campos y valores. No sabe si acabarán en un diploma o en una página, no usa nada de Node.js y tiene una regla:
**todo lo que dice la credencial sale en algún sitio**. Lo que no conoce sale con el nombre que tiene en el modelo. Una prueba recorre el ejemplo y busca cada
texto.

`diploma/content-of-any.ts` hace el diploma con eso. Deja fuera los datos de contacto, porque el diploma se imprime y se enseña. Las credenciales que
genera `issue` tienen su propio lector, `content.ts`, porque se sabe qué llevan y se pueden colocar mejor.

## Validar

Una credencial es JSON-LD: un texto que, con su contexto, se convierte en un grafo. Las reglas de la Comisión están escritas en SHACL y se
aplican a ese grafo. Todo se lee de `resources`, y nunca de la red. Un contexto que no esté ahí es un error: si no, quien escribe la
credencial decidiría qué significa cada palabra.

Una propiedad que el modelo no conoce también es un error. JSON-LD la quitaría sin decir nada, y lo que se ve al leer el fichero no sería lo
que se ha validado.

Quien escribe una credencial a mano lee los problemas uno a uno. El motivo lo escribe `messages.ts` en castellano a partir de la regla que no se cumple (`rule`), y la
parte en la que está, del tipo y del título que tiene en el grafo: lo demás que la identifica ahí sólo existe mientras se valida.

Un fichero con más de cien niveles, unos dentro de otros, no se lee. Las bibliotecas que recorren el grafo se llaman a sí mismas en cada nivel, y con unos
miles no contestan nunca.

## El sello

Es una firma JAdES ([ETSI TS 119 182-1](https://www.etsi.org/deliver/etsi_ts/119100_119199/11918201/)): un JWS con la credencial dentro, tal
cual, sin codificar (RFC 7797). La cabecera es la de las credenciales que acepta el visor de Europass:

| Campo | Qué lleva |
|---|---|
| `alg` | `RS256` con una clave RSA; `ES256`, `ES384` o `ES512` con ECDSA |
| `kid`, `x5t#S256`, `x5c` | Cuál es el certificado del sello: su emisor y su número, su huella y el certificado entero |
| `iat` | Cuándo dice que se selló |
| `b64`, `crit` | Que la credencial va sin codificar, y que no se puede ignorar |

Lo que se añade después de firmar va en `etsiU`, cada pieza codificada en base64url y en este orden:

| Pieza | Nivel | Qué demuestra |
|---|---|---|
| `sigTst` | T | La firma ya existía en ese momento |
| `xVals`, `rVals` | LT | El certificado y los de sus autoridades, y que no estaba revocado |
| `tstVD` | LT | Lo mismo, del servicio de sellos de tiempo |
| `arcTst` | LTA | Todo lo anterior ya existía en ese momento |

Al verificar se admiten además las cabeceras de otros programas, como `x5t#o`, `sigT` o las firmas RSA-PSS.

## Verificar

Las reglas que no se ven en el formato, y que cada una tiene su prueba:

- **Lo que dice quien sella no demuestra nada.** La fecha sólo cuenta si la prueba un sello de tiempo de un servicio de confianza. Sin él, el
  certificado tiene que ser bueno hoy.
- **Sólo una autoridad da certificados.** En cada paso del camino se mira que quien firma lo sea (`basicConstraints`) y cuántas puede tener
  por debajo. Sin esto, cualquiera con un certificado personal podría fabricar el sello de una universidad.
- **Cada servicio, para lo suyo.** Un prestador de certificados de la lista no vale como servicio de sellos de tiempo, ni al revés; y quien
  responde por una autoridad si un certificado está revocado tiene que tener permiso para eso.
- **El emisor se compara con el certificado**, por su identificador y por su nombre. Si el identificador es otro, es otra organización. Un
  nombre distinto no basta para decirlo, porque puede ser una traducción, ni tampoco para darlo por bueno: entonces no se sabe.
- **No se visita la dirección que da un desconocido.** Un certificado dice dónde preguntar por él. Sólo se pregunta cuando ya se confía en su
  autoridad; si no, quien envía una credencial elegiría qué visita esta máquina.
- **De las anuladas, sólo se cree a quien selló la credencial.** La lista tiene que llevar un sello de confianza de la misma organización, aunque el
  certificado sea otro, y decir que es la de esa dirección. Si no, quien controle la web podría poner la de otras credenciales.
- **Lo que no se entiende se rechaza**: un algoritmo desconocido, varias firmas o algo que quien firmó marcó como crítico. SHA-1 no cuenta
  como firma.

### Las listas de confianza

Cada país europeo publica la lista de sus prestadores, y la Comisión, la lista de las listas. Se descargan por HTTPS de sus direcciones
oficiales y se guarda una copia; una copia vieja vale si no se puede descargar otra, porque cada estado lleva su fecha.

**Un límite conocido:** las listas van firmadas (XAdES), y esa firma no se comprueba. Se confía en el HTTPS de quien las publica. Comprobarla
pide firma de XML y seguir los certificados que la Comisión va publicando para cambiarlos. Por lo mismo, una lista que sólo se publica por
HTTP no se usa.

## Anular

La lista es un bit por credencial, comprimida y dentro de una credencial sellada, como dice el
[estándar del W3C](https://www.w3.org/TR/vc-bitstring-status-list/). Lo que no se ve en él:

- **`credentialStatus` lleva dos tipos.** Las reglas europeas piden `CredentialStatus`, y el W3C, `BitstringStatusListEntry`. Sus palabras no están en los
  contextos europeos, así que se añade el del W3C, que está en `resources`.
- **Primero se sella la lista, después se apunta en el registro y al final se escribe.** Si falla el sello, no ha cambiado nada; si falla la escritura, la
  misma orden hace la misma lista.
- **Un sitio repetido en el registro es un error**, y no se sigue: dos credenciales se anularían juntas. Antes de dar uno se mira si otro proceso ha escrito.
- **La dirección de la lista la escribe quien selló la credencial**, que está identificado, pero puede ser cualquier organización con un sello. Sólo se visita
  por HTTPS, no se siguen redirecciones y lo que se descarga tiene un límite, también al descomprimirlo.

## Entregar

`wallet.ts` habla con la [API de la cartera Europass](https://europa.eu/europass/wallet/swagger-ui/index.html), la versión 2: un `POST` con la credencial en un
formulario, y el correo del estudiante en la dirección. No pide ninguna clave. Lo que no se ve en su documentación, y que tiene su prueba:

- **Un 200 no basta.** En mantenimiento contesta 200 con una página web, a lo que sea. Sólo cuenta si lleva el identificador de la credencial.
- **`sendEmail` y `createTemporalWallet` van siempre.** La documentación dice que valen `false` si no se ponen, y en el código valen `true`.
- **Un 409 es que ya la tiene.** También pasa cuando un envío llegó y se perdió la respuesta, así que después de un reintento es una buena noticia.
- **El nombre del fichero acaba en `.jsonld`.** Por él decide si tiene que convertir una credencial antigua, en XML.
- **Ningún error lleva la dirección de la petición**, que tiene el correo, y no se sigue una redirección.

## El visor

Cualquiera le puede enviar cualquier fichero, y lo que enseña lo ha escrito un desconocido. Casi todo lo demás sale de ahí:

- **Cada comprobación, en un hilo aparte** (`server/checker.ts`), con un límite de dos minutos. Si no acaba o falla, se termina el hilo y se pone otro. Hay dos, y
  una cola de veinte: el siguiente recibe un «inténtalo luego».
- **De lo que se envía no queda nada.** Se comprueba en memoria. Si algo falla, en el registro se escribe el nombre del error y dónde ha sido, pero no su
  mensaje, que podría citar la credencial.
- **Nada de la credencial se ejecuta ni sale a otra web.** La página sólo acepta su propio código (`Content-Security-Policy`), una imagen sólo se enseña si
  viene dentro, y un enlace sólo lo es si es de una web, un correo o un teléfono.
- **El servidor sólo visita lo que ha elegido la universidad** (`server/remote.ts`). La dirección de un enlace la escribe cualquiera: tiene que estar dentro de
  una de las webs de la configuración, y no se sigue una redirección.
- **El nombre de quien la emite es el del certificado.** Si la credencial usa otro, se dice al lado.

Lo que dice la credencial lo saca [`reading`](#las-de-otro-programa), y la página sólo lo coloca.

Lo que tiene el foco no se quita nunca de la página. Si se quita, Orca salta a lo siguiente sin decirlo y deja de responder a sus teclas: se perdería la
respuesta. Por eso `main` es siempre el mismo, y lleva el foco mientras se comprueba.

Los textos están en `web/words/es.ts`, que es también el tipo de los demás idiomas: si en uno falta una frase, no compila.

El aspecto parte de tres datos de la universidad, los mismos que el diploma: nombre, color y logotipo. El verde, el ámbar y el rojo de la respuesta no cambian
con ellos, y nunca son lo único que la dice: cada una tiene su forma y sus palabras.

## Los errores

Lo que puede resolver una persona es un `KaducredsError`, con un código que no cambia y un mensaje en castellano que dice qué hacer. Cualquier
otro error es un fallo del programa, y no se esconde.

## Las bibliotecas

La lista está cerrada: añadir una es una decisión. Se aceptan las licencias de `scripts/check_licenses.ts`.

| Para qué | Con qué |
|---|---|
| Certificados y mensajes en ASN.1 | `@peculiar/x509`, `@peculiar/asn1-*`, `asn1js` y `reflect-metadata`, que necesita la primera |
| JSON-LD y grafos | `jsonld`, `n3`, `rdfxml-streaming-parser` |
| Las reglas SHACL | `rdf-validate-shacl` |
| Los datos de un título y de la configuración | `typebox` |
| El XML de un documento de Word | `@rubensworks/saxes`, que ya traía `rdfxml-streaming-parser` |
| Dibujar la portada de una universidad | `@takumi-rs/core`, que coloca y dibuja HTML y CSS. También es un programa compilado, de unos 9 MB |
| Dibujar el diploma | `@napi-rs/canvas`, que lleva Skia dentro, el motor de dibujo de Chrome. Es un programa compilado para cada sistema, de unos 35 MB |
| La página del visor | `react` y `react-dom`. Su letra, Figtree, está en el repositorio |
| Un token o un HSM | `pkcs11js`, que sólo instala quien lo usa |
| Criptografía y red | Node.js |
| Desarrollo | TypeScript, Vitest, Vite, Playwright, axe, oxlint, Prettier, pnpm |

## Las pruebas

| Qué | Con qué | Cuánto |
|---|---|---|
| `pnpm test` | Una autoridad de prueba con sus servicios, que se crea en cada fichero, y OpenSSL para los `.p12`. No usan internet | Segundos |
| `pnpm test:interop` | La librería oficial de la Comisión (DSS), que verifica lo nuestro y sella para que lo verifiquemos; el paquete, instalado como lo haría cualquiera, con un HSM simulado (SoftHSM); el PDF, con Poppler; y los documentos de Word, guardados por LibreOffice. También la imagen del visor. En Docker | Menos de un minuto, después de construir las imágenes |
| `pnpm test:e2e` | El visor en Chromium, Firefox y WebKit, con ventana de ordenador y de móvil: lo que se ve con cada credencial, el teclado, la accesibilidad con axe, y que no pide nada a otra web | Un par de minutos |

Lo que sólo se puede probar a mano: los prestadores de firma remota, el visor y la cartera de Europass, rellenar la plantilla con Word, y el visor con un lector de
pantalla. Con Orca 48 y Firefox se probó el 02/01/2027; con NVDA, JAWS y VoiceOver, todavía no.
