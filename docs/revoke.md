# Anular credenciales

Para quien emite credenciales y necesita poder decir, más adelante, que una ya no vale: se emitió por error, con una nota equivocada o a quien no era.

Una credencial sellada no se puede borrar ni corregir, porque ya la tiene el estudiante. Lo que se puede hacer es publicar en la web de la universidad
**una lista de las anuladas**. Cada credencial dice dónde está esa lista, y quien la comprueba la mira.

> [!WARNING]
> **Hay que decidirlo antes de emitir la primera.** La dirección de la lista va dentro de la credencial, y se sella con ella. Las que se emitan sin
> ella no se podrán anular nunca.

Y una cosa que no depende de la universidad:

> [!IMPORTANT]
> Hoy la lista sólo la miran Kadu Creds y [su visor](viewer.md). El visor de Europass todavía no: la Comisión Europea lo tiene
> [en desarrollo](https://code.europa.eu/qualifications-courses-and-credentials/european-digital-credentials/-/blob/master/edci-viewer/README.md).
> Antes de una promoción entera, deja una [en tu propia cartera](deliver.md#antes-una-prueba) y mira cómo se ve.

## Prepararlo

1. **Elige la dirección** en la que vas a publicar la lista, y ponla en `kaducreds.json`:

   ```json
   {
     "status": { "list": "https://example.org/credenciales/estado.jsonld" }
   }
   ```

   Tiene que empezar por `https://`, abrirse sin contraseña y no llevar a otra. Y tiene que durar: si un día deja de existir, de ninguna de esas
   credenciales se podrá saber si está anulada, y el visor no las dará por comprobadas del todo.

2. **Genera y sella** las credenciales [como siempre](issue.md#generar). Cada una recibe un sitio en la lista. Las
   [hechas con otro programa](own-credentials.md#poder-anularla), al prepararlas o al sellarlas.

3. **Prepara la lista y publícala**, antes de entregar la primera credencial:

   ```bash
   kaducreds revoke
   ```

   Sin decir ninguna credencial, no anula nada: sólo deja `estado.jsonld`, sellada y con todas en regla. Súbela a su dirección.

## Anular una

```bash
kaducreds revoke credentials/0001-COM-1.sealed.jsonld
```

```text
✔ credentials/0001-COM-1.sealed.jsonld: anulada

La lista está en estado.jsonld: una anulada de 6 credenciales. Publícala en su dirección: hasta entonces no cuenta.

  https://example.org/credenciales/estado.jsonld
```

**Sube otra vez la lista a su dirección.** Hasta entonces, no lo sabe nadie.

- Se pueden decir varias a la vez. Si una no se puede anular, no se anula ninguna.
- Si ya no tienes el fichero, vale su identificador, `urn:credential:…`, que también está en el registro.
- La lista no dice por qué, y nadie avisa al estudiante. Eso es cosa de la universidad, con su procedimiento.

Para **corregir** una credencial, anúlala, guarda sus ficheros en otro sitio y [genera otra](issue.md#generar) con los datos buenos: basta un fichero de
notas con las filas de ese estudiante.

## El registro

Qué sitio de la lista tiene cada credencial, y cuáles están anuladas, se apunta en `status-register.jsonl`, junto a `kaducreds.json`. No lleva ningún
nombre ni ninguna nota, sólo identificadores.

> [!WARNING]
> **Haz copias de ese fichero.** Sin él no se puede volver a hacer la lista, y por tanto no se puede anular ninguna más.

Sólo se le añaden líneas. Usa siempre el mismo, aunque emitas desde varios ordenadores: con dos registros distintos, dos credenciales podrían tener el
mismo sitio, y se anularían juntas. Para ponerlo en otro lado, `"register"`:

```json
{
  "status": {
    "list": "https://example.org/credenciales/estado.jsonld",
    "register": "/datos/credenciales/status-register.jsonl"
  }
}
```

Anular no tiene marcha atrás, porque quien haya mirado la lista ya lo sabe. Si te has equivocado y todavía no la has publicado, borra del registro la
línea que empieza por `{"revoked"` y repite `kaducreds revoke`.

## Qué se sabe de la lista

- **No dice de quién es cada sitio.** Cualquiera puede descargarla y contar cuántas hay anuladas, pero no cuáles. Los sitios se reparten al azar.
- **La universidad no sabe qué credencial se está comprobando**, sólo que alguien ha descargado la lista. Kadu Creds la guarda cinco minutos.
- **Está sellada, con el mismo sello que las credenciales.** Quien comprueba una no hace caso de una lista de otra organización. Cuando renueves el
  certificado, sella las siguientes con el nuevo: vale si tiene el mismo número de identificación.
- **Quien controle esa web puede poner una lista de antes**, también sellada, en la que una credencial todavía no estaba anulada. Protégela como el resto
  de la sede.
- **Caben 131.072 credenciales.** Cuando se llene, `issue` lo dice: pon otra dirección y otro registro, y guarda los de antes para anular las suyas.

El formato es el del W3C, [Bitstring Status List](https://www.w3.org/TR/vc-bitstring-status-list/), el mismo que usan otros programas de credenciales
verificables. De otros emisores se entiende también cuando una está **suspendida**, que es una anulación que se puede levantar. Kadu Creds no suspende.
