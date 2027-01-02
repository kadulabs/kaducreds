# Comprobar

```bash
kaducreds verify diploma.sealed.jsonld
```

Para que cualquiera compruebe una en una página web está [nuestro visor](viewer.md), que pone cada universidad. Sin instalar nada está el [visor de Europass](https://europa.eu/europass/digital-credentials/viewer/), la
página oficial de la Comisión Europea. Este comando es para comprobar muchas, para hacerlo desde otro programa, o para que la credencial no
salga de tu máquina. [Qué es cada cosa](../README.md#qué-es-cada-cosa).

## Qué se comprueba

| | Qué | Está mal si |
|---|---|---|
| **Formato** | Cumple el modelo europeo | Falta algo obligatorio, o sobra algo que no existe |
| **Sello** | Nadie la ha cambiado, el certificado es de un prestador de confianza, era bueno cuando se selló y no estaba revocado | Falla cualquiera de esas cosas |
| **Emisor** | Quien dice que la emite es quien la ha sellado, por su número de identificación y por su nombre | Son organizaciones distintas |
| **Vigencia** | Las fechas de la credencial | Ha caducado, o todavía no vale |
| **Anulación** | Si dice dónde mirar si la han anulado, lo que dice [la lista](revoke.md) de quien la emitió | Está anulada o suspendida |
| **Acreditación** | Las acreditaciones que dice tener quien la emite | Sólo informa: nadie las comprueba |

Que el **emisor** coincida es tan importante como el sello. Sin mirarlo, cualquier organización con un sello auténtico podría emitir
títulos en nombre de otra.

El nombre que se enseña es el del certificado, que es el que ha comprobado una autoridad. Si la credencial trae el número de quien la ha sellado
junto a un nombre que no se parece al suyo, no se da por buena: se dicen los dos, para que lo mire una persona.

Si no dice dónde mirar si está **anulada**, sólo informa: es lo que pasa hoy con casi todas. Si lo dice y la lista no contesta, no es de quien la emitió
o está en un formato desconocido, no se sabe, y no se da por buena. Sólo se mira cuando el sello es de confianza: si no, la dirección es la de un
desconocido, y no se visita.

## Las tres respuestas

| | Significa | El comando termina con |
|---|---|---|
| ✔ Verificada | Se ha comprobado todo y está bien | `0` |
| ✘ No es válida | Algo está mal | `1` |
| ? No se ha podido comprobar todo | Un servicio no responde, por ejemplo. Más tarde puede ser distinto | `3` |

Termina con `2` si no se ha podido hacer: el fichero no existe, no es una credencial o la orden está mal escrita.

## Desde otro programa

`--json` da lo mismo, con códigos que no cambian y sin textos:

```bash
kaducreds verify diploma.sealed.jsonld --json | jq '.result, .checks.seal.code'
```

```json
"rejected"
"broken"
```

## En quién se confía

En los prestadores de las [listas de confianza europeas](https://eidas.ec.europa.eu/efda/trust-services/browse/eidas/tls), que se
descargan la primera vez y se guardan doce horas en `~/.cache/kaducreds`. Cuenta lo que decía la lista en el momento de sellar, y no lo que
dice hoy.

Para confiar además en otra autoridad, o sólo en ella, en `kaducreds.json`:

```json
{
  "trust": {
    "roots": ["autoridad-de-prueba.pem"],
    "europeanLists": false
  }
}
```

## Sin conexión

Con `--offline` no se pregunta nada a nadie, tampoco si la credencial está anulada. Valen las listas que ya se hayan descargado y lo que el sello lleve dentro. Una credencial de
nivel `LT` o `LTA` lleva todo lo que hace falta; con una de nivel `B` o `T` no se puede saber si el certificado estaba revocado, y así lo
dice.

## Sólo el formato

`validate` sirve también antes de sellar, y dice qué falta y dónde:

```console
$ kaducreds validate diploma.jsonld
✘ La credencial no cumple el modelo europeo:
  - issuer: Less than 1 values (en urn:credential:…)
```

Los textos de cada problema son los de la herramienta que aplica las reglas europeas, y están en inglés.
