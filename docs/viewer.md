# El visor

Una página web donde cualquiera abre una credencial y ve si es auténtica y qué dice. La pone la universidad en su web, con su nombre, su color y su
logotipo, y sirve para las credenciales de cualquier otra.

Es para quien recibe una: una empresa, otra universidad o el propio estudiante. No hay que instalar nada, tener una cuenta ni saber qué es un sello.

![El visor con una credencial auténtica: una franja verde dice que nadie la ha cambiado, que la emitió la Universidad de Ejemplo y que sigue vigente. Debajo, el título, la persona, los créditos y el diploma](images/viewer.png)

Debajo está todo lo que dice la credencial, parte por parte, y cada cosa que se ha comprobado. [Qué significa cada una](verify.md).

Si alguien la ha cambiado, no está sellada o el sello es de otro, se ve en toda la página, también en el diploma y en una copia impresa. Así nadie
puede enseñar sólo el trozo que le interesa:

![La misma credencial con una nota cambiada: una franja roja dice que no es válida, y «No válida» cruza los datos y el diploma](images/viewer-not-valid.png)

Cuando no se ha podido comprobar todo, por ejemplo porque una autoridad no contesta, lo dice, y no la da por buena ni por falsa.

## Probarlo

Con las credenciales y el sello de prueba que se crean en [el README](../README.md#probarlo), desde una copia del repositorio:

```bash
pnpm viewer --config test-seal/kaducreds.json
```

Abre <http://127.0.0.1:8080> y elige `credentials/0002-COM.sealed.jsonld`.

## Ponerlo en un servidor

Con Docker, desde una copia del repositorio. Todavía no hay una imagen publicada:

```bash
docker build --file packages/viewer/Dockerfile --tag kaducreds-viewer .
docker run --detach --name visor --restart unless-stopped --publish 127.0.0.1:8080:8080 \
  --read-only --cap-drop ALL --security-opt no-new-privileges \
  --volume ./config:/config:ro --env KADUCREDS_CONFIG=/config/kaducreds.json \
  --volume kaducreds-cache:/cache \
  kaducreds-viewer
```

La carpeta `config` tiene el `kaducreds.json` de la universidad y su logotipo. Es [el mismo fichero](issue.md#la-universidad) que se usa para los
diplomas, y del visor sólo cuentan estas opciones:

| Opción | |
|---|---|
| `institution` | El nombre, el color, el logotipo y la web. Sin ella, el visor no lleva la imagen de nadie |
| `viewer.sources` | De qué webs puede traer una credencial, para [abrirla con un enlace](#abrir-una-credencial-con-un-enlace). Sin ella, de ninguna |
| `trust.roots` | Otras autoridades en las que confiar, además de las europeas. Sólo hace falta para pruebas |
| `trust.europeanLists` | `false` para no usar las listas europeas |

**No pongas en esa carpeta la clave del sello ni nada más.** El visor no sella, y está abierto a cualquiera.

Sin Docker, con Node.js 24 o posterior y pnpm:

```bash
pnpm install
pnpm viewer --config config/kaducreds.json --port 8080
```

| Opción | Variable | Si no se dice |
|---|---|---|
| `--config` | `KADUCREDS_CONFIG` | Sin la imagen de nadie, y con las listas europeas |
| `--host` | `HOST` | `127.0.0.1`. En Docker, todas |
| `--port` | `PORT` | `8080` |

### Delante, el servidor web de la universidad

El visor habla HTTP. El HTTPS lo pone el servidor web que ya tengas, que le pasa las peticiones. Ese servidor tiene que hacer tres cosas:

- **Aceptar ficheros de 20 MB.** Algunos, como nginx, traen un máximo de 1 MB.
- **Esperar dos minutos.** Es lo más que puede tardar una comprobación.
- **Limitar cuántas peticiones hace cada dirección.** Se comprueban dos credenciales a la vez, y hasta veinte esperan. Lo normal es menos de un segundo,
  pero alguien puede hacer un fichero a propósito que ocupe los dos minutos, y repetirlo.

Ponlo en el dominio de la universidad, y enlázalo desde su página de títulos. Cualquiera puede copiar esta página y hacer que diga siempre que sí: lo
que permite fiarse es la dirección.

Para saber si funciona, `/healthz` contesta `ok`.

### A qué se conecta

| A dónde | Para qué |
|---|---|
| `ec.europa.eu`, y la web de cada país que publique su lista | Las listas de confianza europeas. Las guarda, y las renueva al menos cada doce horas |
| Las webs de `viewer.sources` | Traer la credencial de un enlace |
| La web de quien emitió la credencial, si ella lo dice y su sello es de confianza | Mirar si está [anulada](revoke.md). Guarda la lista cinco minutos |
| Las autoridades que dan los certificados | Saber si el de una credencial está revocado, cuando ella no lo lleva dentro |

La primera vez que llega una credencial de otro país, su lista puede tardar medio minuto. Después, no.

## Abrir una credencial con un enlace

Para que alguien la vea sin tener el fichero, por ejemplo desde un currículum, el enlace es la dirección del visor, `#from=` y la de la credencial:

```text
https://visor.example.org/#from=https://example.org/credenciales/5d0c2f1e9b7a/COM.sealed.jsonld
```

El visor sólo trae las que estén en las webs que diga `kaducreds.json`. Cada una acaba en `/`, y vale también todo lo que tenga dentro:

```json
{
  "viewer": { "sources": ["https://example.org/credenciales/"] }
}
```

Publicar los ficheros es cosa de tu servidor web. Ten en cuenta que **quien tiene el enlace puede leer la credencial**, con el nombre y las notas:

- Publica sólo la de quien lo haya pedido, y quítala cuando lo pida.
- Ponla en una carpeta con un nombre que no se pueda adivinar, como `openssl rand -hex 16`. Los que pone `kaducreds`, como `0002-COM`, van seguidos.
- No dejes que tu servidor enseñe la lista de lo que hay en una carpeta, ni que lo guarden los buscadores.

Lo que va detrás de `#` no llega al servidor web al abrir la página, así que la dirección no queda en su registro.

## Los datos de las personas

Una credencial tiene el nombre de una persona y sus notas. El visor **no guarda ninguna**: llega al servidor, se comprueba en su memoria y se olvida.
No hay base de datos, *cookies* ni estadísticas, y la página no pide nada a otras webs. En el registro del servidor no queda nada de lo que dice una
credencial, tampoco cuando algo falla.

La página lo cuenta antes de abrir el fichero. Lo que hagas con el registro del servidor web que va delante, que guarda la dirección de quien entra, es
cosa de la universidad.

## Lo que todavía no hace

- **No abre una credencial desde la cartera Europass:** hay que descargar el fichero.
- **Sólo está en español y en inglés.** La credencial se lee en cualquiera de los idiomas que tenga.
