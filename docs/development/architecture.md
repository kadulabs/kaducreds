# Arquitectura

Las piezas, el formato del sello y las reglas del código. El motivo de cada elección está en [las decisiones](decisions.md), y lo que tiene
que hacer, en [los requisitos](requirements.md).

## Vista general

Cada proyecto es un paquete, con su carpeta en `packages`, y en la raíz sólo está lo que comparten. Hoy hay uno, `kaducreds`, con la librería y
el comando. El visor será otro, `packages/viewer`, y comprobará las credenciales con la librería.

El comando no hace nada que no haga la librería: lee ficheros, la llama y lo cuenta.

```mermaid
flowchart TB
    CLI["cli: el comando"] --> SIGN["sign: sellar una credencial"]
    CLI --> VERIFY["verify: comprobarla"]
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
| `packages/kaducreds/src/elm` | Leer una credencial, validarla y saber quién dice que la emite |
| `packages/kaducreds/src/seal` | El sello: `jades.ts` lo escribe y lo lee; `timestamp.ts` pide y comprueba sellos de tiempo, y `revocation.ts`, si un certificado está revocado |
| `packages/kaducreds/src/keys` | Las claves. Todas son un `SealKey`, así que quien sella no sabe dónde está |
| `packages/kaducreds/src/trust` | Las listas europeas y el camino de un certificado hasta alguien de confianza |
| `packages/kaducreds/src/test-seal` | Una autoridad y sus servicios, para probar. También son el apoyo de las pruebas |
| `packages/kaducreds/src/cli` | El comando y lo que dice |
| `packages/kaducreds/resources` | [Ficheros de otros](../../packages/kaducreds/resources/README.md): las reglas y los contextos europeos |
| `examples` | Una credencial inventada |
| `tests/interop` | Las pruebas con programas de otros |

## Validar

Una credencial es JSON-LD: un texto que, con su contexto, se convierte en un grafo. Las reglas de la Comisión están escritas en SHACL y se
aplican a ese grafo. Todo se lee de `resources`, y nunca de la red. Un contexto que no esté ahí es un error: si no, quien escribe la
credencial decidiría qué significa cada palabra.

Una propiedad que el modelo no conoce también es un error. JSON-LD la quitaría sin decir nada, y lo que se ve al leer el fichero no sería lo
que se ha validado.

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
- **El emisor se compara con el certificado**, por su identificador y, si no lo hay, por su nombre. Un nombre distinto no basta para decir que
  es otra organización, porque puede ser una traducción: entonces no se sabe.
- **No se visita la dirección que da un desconocido.** Un certificado dice dónde preguntar por él. Sólo se pregunta cuando ya se confía en su
  autoridad; si no, quien envía una credencial elegiría qué visita esta máquina.
- **Lo que no se entiende se rechaza**: un algoritmo desconocido, varias firmas o algo que quien firmó marcó como crítico. SHA-1 no cuenta
  como firma.

### Las listas de confianza

Cada país europeo publica la lista de sus prestadores, y la Comisión, la lista de las listas. Se descargan por HTTPS de sus direcciones
oficiales y se guarda una copia; una copia vieja vale si no se puede descargar otra, porque cada estado lleva su fecha.

**Un límite conocido:** las listas van firmadas (XAdES), y esa firma no se comprueba. Se confía en el HTTPS de quien las publica. Comprobarla
pide firma de XML y seguir los certificados que la Comisión va publicando para cambiarlos. Por lo mismo, una lista que sólo se publica por
HTTP no se usa.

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
| Un token o un HSM | `pkcs11js`, que sólo instala quien lo usa |
| Criptografía y red | Node.js |
| Desarrollo | TypeScript, Vitest, oxlint, Prettier, pnpm |

## Las pruebas

| Qué | Con qué | Cuánto |
|---|---|---|
| `pnpm test` | Una autoridad de prueba con sus servicios, que se crea en cada fichero, y OpenSSL para los `.p12`. No usan internet | Segundos |
| `pnpm test:interop` | La librería oficial de la Comisión (DSS), que verifica lo nuestro y sella para que lo verifiquemos; y el paquete, instalado como lo haría cualquiera, con un HSM simulado (SoftHSM). En Docker | Menos de un minuto, después de construir las imágenes |

Lo que sólo se puede probar a mano: un certificado real, los prestadores de firma remota y el visor de Europass.
