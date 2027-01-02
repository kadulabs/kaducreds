# La portada de la credencial

Para quien se ocupa de la imagen de una universidad. El diploma de una credencial tiene dos partes:

- **La portada** es la primera página, la que se ve en una cartera digital. La puede diseñar cada universidad, entera.
- **Las demás páginas** las hace Kadu Creds con lo que diga cada credencial: qué se aprende, cómo se evalúa, quién la emite. De ellas se eligen los dos colores, el
  nombre y el logotipo, que están en [la configuración](issue.md#la-universidad).

![La segunda página de un diploma: el logotipo arriba, los títulos en granate con una línea dorada, y en dos columnas qué es, de qué se compone, qué se aprende y quién lo emite](images/other-pages.png)

Sin tocar nada hay una portada de serie, que también usa esos colores, ese nombre y ese logotipo. Si quieres otra, parte de una de las de ejemplo o haz la tuya. Es una página web de
una sola hoja, con HTML y CSS, sin programar nada.

Vale para todo lo que sale de aquí: [los títulos y las microcredenciales](issue.md), y [las credenciales propias](own-credentials.md).

## Las de ejemplo

Están en [`examples/covers`](../examples/covers). Son para copiarlas y cambiarlas, y todas se adaptan a tus colores y a tu logotipo.

| ![Portada sobria: una línea vertical separa los rótulos de los datos](images/covers/sober.png) | ![Portada clásica: un marco doble, con el logotipo arriba y todo centrado](images/covers/classic.png) |
|---|---|
| **[Sobria](../examples/covers/sober)**: la tipografía y una línea, sin nada más | **[Clásica](../examples/covers/classic)**: un marco doble y letra con remates, todo centrado |
| ![Portada moderna: el nombre arriba, muy grande, y debajo una franja granate con el curso](images/covers/modern.png) | ![Portada viva: figuras geométricas de colores a la derecha y el texto a la izquierda](images/covers/vivid.png) |
| **[Moderna](../examples/covers/modern)**: una franja de tu color, y el nombre a todo lo ancho | **[Viva](../examples/covers/vivid)**: figuras con tus dos colores |
| ![Portada de gala: fondo granate oscuro con un haz de luz y el nombre en dorado](images/covers/elegant.png) | ![Portada vertical: una hoja vertical con el nombre arriba y una columna granate abajo a la derecha](images/covers/vertical.png) |
| **[De gala](../examples/covers/elegant)**: fondo oscuro, y el nombre en el color secundario | **[Vertical](../examples/covers/vertical)**: para el que se cuelga en la pared |

Pruébalas con tu título sin cambiar la configuración:

```bash
kaducreds preview titulo.json --cover portada/cover.html
```

## Poner la tuya

1. **Copia la carpeta de una de ejemplo** junto a `kaducreds.json`. Aquí se llama `portada`.
2. **Di dónde está**, en `kaducreds.json`:

   ```json
   {
     "institution": {
       "name": "Universidad de Ejemplo",
       "color": "#7b1e3a",
       "secondaryColor": "#b07d2b",
       "cover": "portada/cover.html"
     }
   }
   ```

3. **Mira cómo queda**, y repítelo con cada cambio:

   ```bash
   kaducreds preview titulo.json
   ```

Deja un PDF, `diploma-preview.pdf`. Primero van todas las portadas, en cada idioma y dos veces: a nombre de una persona cualquiera, y de otra con un nombre larguísimo. Detrás van
las demás páginas. Si algo no queda bien, lo dice:

```text
✘ portada/cover.html: hay 2 errores
  - Línea 31: «{{grade}}» está vacío. Si alguien puede no tenerlo, pon ese trozo entre «{{#grade}}» y «{{/grade}}».
  - Página 2, página 4: {{student}} no cabe en su sitio. Dale más espacio, o haz que se encoja: «white-space: nowrap; text-fit: shrink».
```

Pruébala con todo lo que emitas, y no sólo con un título: también sirve con [una credencial propia](own-credentials.md) y con
[un modelo con huecos](own-credentials.md#muchas-iguales). Un taller no tiene créditos ni nota, y la portada es la misma.

> [!TIP]
> Un asistente de inteligencia artificial lo hace bien si le das esta página, una de las de ejemplo y una imagen de vuestro diploma en papel. Pásale lo que diga `preview`, y
> mira tú el resultado.

## Los datos

Cada dato se pide por su nombre, entre llaves dobles: `{{student}}`.

| Nombre | Qué es | Puede faltar |
|---|---|---|
| `student` | El nombre completo | |
| `title` | El de la microcredencial, el título o la actividad | |
| `kind` | Qué es: «Microcredencial universitaria» | Sí |
| `institution` | La universidad | |
| `certifies`, `hasPassed` | «certifica que» y «ha superado», o lo que corresponda: «ha participado en» | |
| `credits`, `work` | «3 ECTS» y «75 horas» | Sí |
| `grade` | «9,3 / 10», o «Apto». El título completo no tiene | Sí |
| `level` | El nivel europeo | Sí |
| `date`, `until` | La fecha, y hasta cuándo vale | Sí |
| `notice` | El aviso de que lo que vale es el fichero sellado, y no la imagen | |
| `color`, `secondaryColor` | Los de la configuración: `background: {{color}}`. Si sólo hay uno, los dos son ese | |
| `logo` | El de la configuración: `<img src="{{logo}}">`. Si es para fondo oscuro, está también `{{#logoForDark}}` | Sí |
| `language` | El idioma: `es` o `en` | |

**Lo que puede faltar se pone dentro de una parte**, que se quita entera si no hay dato, con lo que lo rodea:

```html
{{#grade}}<p>Calificación: <strong>{{grade}}</strong></p>{{/grade}}
```

Un dato vacío fuera de una parte es un error: así ningún diploma sale con «Calificación:» y nada detrás. Con `^` es al revés, sólo si no lo hay:
`{{^grade}}Sin calificación{{/grade}}`.

**Todos los datos seguidos, con su rótulo**, que ya sale en el idioma de cada diploma:

```html
{{#facts}}<p>{{label}}: {{value}}</p>{{/facts}}
```

**Un texto tuyo en cada idioma**, o sólo para el título completo (`programme`) o para una de sus partes (`unit`):

```html
{{#es}}En Ejemplo, a {{date}}{{/es}}{{#en}}Issued in Ejemplo, {{date}}{{/en}}
{{#programme}}<p>Título propio</p>{{/programme}}
```

**Los [datos propios](issue.md#otros-datos)**, que no salen en la portada si no se piden. Uno, por su rótulo, en cualquiera de sus idiomas, o todos seguidos:

```html
{{#note.Mención}}<p>Con mención: {{note.Mención}}</p>{{/note.Mención}}
{{#notes}}<p>{{label}}: {{value}}</p>{{/notes}}
```

**Cualquier otro dato de la credencial**, por el sitio que tiene en ella. Si en ese sitio hay varios, `.0` es el primero:

```html
Expediente {{credential.credentialSubject.identifier}}
```

## La página

- **Es un A4 horizontal.** Vertical, con `@page { size: A4 portrait }`. Las medidas en milímetros son las del papel.
- **El CSS va en `<style>`.** Se admite casi todo lo que sirve para colocar cosas en una página: flexbox, grid, posiciones, degradados, giros, SVG. Lo que no tiene
  efecto, `preview` lo avisa.
- **Las imágenes y las letras van en la carpeta de la portada**, o en otra dentro de ella. No se descarga nada de internet, así que el diploma sale igual dentro de diez
  años.
- **No se ejecuta ningún programa**: nada de `<script>`.
- **La hoja no tiene márgenes**, y `<body>` la ocupa entera.
- **Para que valga cualquier color**, se puede fijar su claridad, de 0 (negro) a 1 (blanco), y dejar lo demás: `oklch(from {{color}} 0.3 c h)`. Así lo hacen las de ejemplo.

Las letras que ya están son Public Sans (normal y seminegrita) e Ibarra Real Nova (cursiva, seminegrita y negrita). Otra se añade con su fichero, TTF o WOFF2, si su licencia lo permite:

```css
@font-face {
  font-family: 'La de la universidad';
  src: url('letras/corporativa.ttf');
}
```

Un nombre puede tener letras que la vuestra no tiene, como una `ő` o una `ñ`. Si pasa, se usa la de Kadu Creds, y si tampoco la tiene, es un error.

## Un nombre largo

Es lo que más falla. Hay dos maneras, y las dos necesitan una caja con su anchura:

- **Que se encoja**: `white-space: nowrap; text-fit: shrink`. Todos los nombres ocupan una línea, y los largos tienen la letra más pequeña.
  No le pongas `letter-spacing`, porque ese espacio no se encoge.
- **Que ocupe varias líneas**: deja sitio debajo, o coloca lo demás con flexbox para que baje. Con `text-fit: shrink`, sin `nowrap`, sólo encoge si un apellido no cabe entero
  en una línea.

Con el nombre de un curso pasa lo mismo.

## Lo que se comprueba

Antes de generar la primera credencial se miran **todos** los diplomas, porque una credencial sellada no se corrige. Con uno solo que esté mal no se genera ninguna:

- un texto que se sale de su sitio o de la página, o que tapa a otro, salvo que esté dentro de un `<svg>`;
- un dato vacío, o un nombre de dato que no existe;
- una imagen que falta, o una letra que no tiene ninguna fuente.

Se dice de quién es por su identificador, y nunca por su nombre:

```text
No todas las credenciales quedan bien con la portada portada/cover.html:
- 0017-COM-1, 0017-COM-2: {{student}} no cabe en su sitio. Dale más espacio, o haz que se encoja: «white-space: nowrap; text-fit: shrink».
```

Lo que no se comprueba es si se lee bien. Un texto gris claro sobre blanco no da ningún error: míralo tú.

## Firmas, sellos y escudos

Se pueden poner como imágenes, pero **no valen nada**. Cualquiera puede copiar una firma dibujada, y quien la ve puede creer que es lo que demuestra que el
diploma es auténtico. Lo que lo demuestra es [el sello electrónico](seal.md) del fichero, que se comprueba en [un visor](verify.md).

Por eso conviene que la portada lleve siempre `{{notice}}`, y que no tenga una firma ni un código QR que parezcan una garantía.
