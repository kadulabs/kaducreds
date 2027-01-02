# Sellar

Para quien va a poner en marcha el sellado en una universidad. Para probarlo antes, sin certificado, basta con
[el sello de prueba](../README.md#probarlo).

## Qué hace falta

1. **Un certificado de sello electrónico a nombre de la universidad**, cualificado y de un prestador que esté en las
   [listas de confianza europeas](https://eidas.ec.europa.eu/efda/trust-services/browse/eidas/tls). El certificado personal de alguien no
   sirve: el sello es de la organización, y así se comprueba.
2. **Un sitio donde guardar su clave.** Quien la tenga puede emitir títulos falsos a nombre de la universidad que cualquier visor dará por
   buenos. Es la decisión más importante.
3. **Un servicio de sellos de tiempo**, que demuestra cuándo se selló. Si no se dice otro, se usa el de Sectigo, que es cualificado y no
   pide cuenta.

### Conseguir el certificado en España

Las administraciones públicas, también las universidades públicas, pueden pedir el
[certificado de sello electrónico de la FNMT](https://www.sede.fnmt.gob.es/certificados/administracion-publica/informacion-general/certificado-de-sello-electronico).
Según su documentación (consultada en octubre de 2026) hacen falta un acuerdo con la FNMT, una resolución que cree el sello y diga para qué
se usa, y una persona responsable de solicitarlo. La clave la genera la universidad, donde se vaya a quedar, y la FNMT sólo recibe la
parte pública. Dura tres años. Otros prestadores tienen productos parecidos, y algunos guardan ellos la clave y sellan por la red.

Pregunta antes en la secretaría general: puede que la universidad ya tenga uno para otros trámites.

## Dónde guardar la clave

De menos a más seguro:

| Dónde | Si alguien entra en la máquina | `type` |
|---|---|---|
| Un fichero `.p12`, con contraseña | Se la puede llevar, y no se nota | `p12` |
| Un token, una tarjeta o un HSM | Puede usarla, pero no copiarla | `pkcs11` |
| Un prestador de firma remota | Puede usarla mientras tenga las credenciales del servicio | `csc` |

El fichero sirve para empezar. Si se usa, que sea en una máquina dedicada, fuera de carpetas sincronizadas y con la contraseña en un
gestor de secretos.

## La configuración

En un fichero `kaducreds.json`, en el directorio desde el que se sella o donde diga `--config`. Las rutas son relativas a ese fichero.

```json
{
  "seal": {
    "key": { "type": "p12", "file": "sello.p12" }
  }
}
```

```bash
read -rs KADUCREDS_PASSWORD && export KADUCREDS_PASSWORD
kaducreds sign diploma.jsonld                # deja diploma.sealed.jsonld
kaducreds sign promocion-2026/*.jsonld       # muchas, con una sola contraseña
```

**La contraseña y el PIN nunca van en el fichero**, sino en una variable de entorno. Si las que se dicen abajo no convienen, cada opción
que acaba en `Env` lleva el nombre de otra.

### Un fichero

| Opción | |
|---|---|
| `file` | El fichero `.p12` o `.pfx` |
| `passwordEnv` | Si la contraseña no está en `KADUCREDS_PASSWORD` |

Si dice que usa un cifrado que no se admite, es que se exportó con uno muy antiguo. Vuelve a exportarlo eligiendo AES.

### Un token o un HSM

```json
{
  "seal": {
    "key": { "type": "pkcs11", "library": "/usr/lib/libfabricante.so", "token": "SELLO", "label": "sello-2026" }
  }
}
```

| Opción | |
|---|---|
| `library` | La biblioteca PKCS#11 del fabricante |
| `token` | La etiqueta del dispositivo, si hay varios |
| `label` | La etiqueta de la clave, si hay varias |
| `pinEnv` | Si el PIN no está en `KADUCREDS_PIN` |

Hace falta instalar además `pkcs11js`, que se compila en cada máquina: `npm install pkcs11js`. El certificado tiene que estar en el
dispositivo, con el mismo identificador que la clave.

> [!WARNING]
> Un PIN equivocado gasta un intento, y con pocos el dispositivo se bloquea. Pruébalo una vez a mano antes de automatizarlo.

### Un prestador de firma remota

Con la [API del Cloud Signature Consortium](https://cloudsignatureconsortium.org/resources/download-api-specifications/), versión 2. Sólo
se envía la huella de cada credencial, y no la credencial.

```json
{
  "seal": {
    "key": { "type": "csc", "url": "https://firma.example.org", "credential": "sello-2026", "clientId": "universidad" }
  }
}
```

| Opción | |
|---|---|
| `url`, `credential`, `clientId` | Los da el prestador |
| `clientSecretEnv` | Si el secreto no está en `KADUCREDS_CLIENT_SECRET` |
| `accessTokenEnv` | La variable con el *token*, si el prestador da uno en vez de un cliente |
| `pinEnv` | La variable con el PIN, si lo pide |
| `authorize` | `false` si el prestador no pide autorizar cada firma |

## El nivel

| `level` | Demuestra | Cuándo |
|---|---|---|
| `B` | Quién sella, y que nada ha cambiado | Pruebas |
| `T` | También cuándo | |
| `LT` | También que el certificado era bueno en ese momento, con las respuestas de su autoridad dentro | |
| `LTA` | Todo lo anterior, protegido con otro sello de tiempo para poder comprobarlo dentro de muchos años | Siempre. Es el que se usa si no se dice otro |

La Comisión Europea pide `LT` o `LTA` para dejar una credencial en la cartera Europass. Además, con `LTA` se puede comprobar aunque el
certificado haya caducado o la autoridad que lo dio ya no responda.

Otras opciones de `seal`:

| Opción | |
|---|---|
| `timestampUrl` | Otro servicio de sellos de tiempo (RFC 3161) |

## Lo que se hace antes de sellar

A una credencial [hecha con otro programa](own-credentials.md) le puede faltar algo que exige el modelo europeo y es igual en todas, como el diploma o las
fechas. `sign` se lo pone, y dice qué ha puesto. Lo que ya tiene no lo cambia, y a las que genera `issue` no les falta nada.

Después la comprueba. Un sello no se puede retirar, así que se niega a sellar si:

- la credencial no cumple el modelo europeo;
- quien dice que la emite no es la organización del certificado;
- el certificado está revocado;
- ya existe un fichero con el nombre del resultado.

`--skip-checks` se salta las dos primeras, y sólo debería usarse para hacer pruebas.

## Antes de usarlo de verdad

- **Sella una credencial de prueba con el certificado real y ábrela en el
  [visor de Europass](https://europa.eu/europass/digital-credentials/viewer/)**, antes de emitir la primera.
- Aísla la máquina que sella: que nadie pueda llegar a ella desde internet, y que sólo acepte datos de donde deben venir.
- Guarda un registro de cada sello: qué credencial, para quién, cuándo y a partir de qué acta. Kadu Creds no lo hace.
- Apunta cuándo caduca el certificado. Lo ya sellado con `LTA` seguirá siendo válido, pero no se podrá sellar más.
- Una credencial tiene datos personales y no está cifrada: quien tenga el fichero puede leerlo.
