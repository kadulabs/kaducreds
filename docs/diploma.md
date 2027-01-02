# El diploma de tu universidad

Para quien se ocupa de la imagen de una universidad. Con su nombre, su color y su logotipo, [la configuración](issue.md#la-universidad) ya da un diploma que es
suyo. Si tiene que ser otro, como el que entrega en papel, se pone su diseño: una página web de una sola hoja, con HTML y CSS, sin programar nada.

Vale para todo lo que sale de aquí: [los títulos y las microcredenciales](issue.md), y [las credenciales propias](own-credentials.md).

El diseño es el de la primera página, que es la que se ve en una cartera digital. Detrás, Kadu Creds sigue poniendo las de siempre, con los
resultados de aprendizaje, la evaluación y los datos de quien emite.

## Empezar

1. **Copia [el ejemplo](../examples/own-design/diploma.html)** en una carpeta junto a `kaducreds.json`, que aquí se llama `diseno`.
2. **Di dónde está**, en `kaducreds.json`:

   ```json
   {
     "institution": {
       "name": "Universidad de Ejemplo",
       "diploma": "diseno/diploma.html"
     }
   }
   ```

3. **Mira cómo queda**, y repítelo con cada cambio:

   ```bash
   kaducreds preview titulo.json
   ```

Deja un PDF, `diploma-preview.pdf`, con cada diploma del título en cada idioma, y dos veces: a nombre de una persona cualquiera, y de otra con un nombre
larguísimo. Si algo no queda bien, lo dice:

```text
✘ diseno/diploma.html: hay 2 errores
  - Línea 31: «{{grade}}» está vacío. Si alguien puede no tenerlo, pon ese trozo entre «{{#grade}}» y «{{/grade}}».
  - Página 2, página 4: {{student}} no cabe en su sitio. Dale más espacio, o haz que se encoja: «white-space: nowrap; text-fit: shrink».
```

Pruébalo con todo lo que emitas, y no sólo con un título: también sirve con [una credencial propia](own-credentials.md) y con
[un modelo con huecos](own-credentials.md#muchas-iguales). Un taller no tiene créditos ni nota, y el diseño es el mismo.

Así queda el del ejemplo, sin cambiar nada:

![Diploma con el diseño del ejemplo: arriba, en blanco, la universidad y el nombre de Inés Muestra Ejemplo; abajo, en granate, el título de Comunicación de la ciencia](images/own-design.png)

> [!TIP]
> Un asistente de inteligencia artificial lo hace bien si le das esta página, el ejemplo y una imagen de vuestro diploma en papel. Pásale lo que diga `preview`, y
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
| `color`, `logo` | Los de la configuración: `background: {{color}}` y `<img src="{{logo}}">` | `logo` |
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

**Cualquier otro dato de la credencial**, por el sitio que tiene en ella. Si en ese sitio hay varios, `.0` es el primero:

```html
Expediente {{credential.credentialSubject.identifier}}
```

## La página

- **Es un A4 horizontal.** Vertical, con `@page { size: A4 portrait }`. Las medidas en milímetros son las del papel.
- **El CSS va en `<style>`.** Se admite casi todo lo que sirve para colocar cosas en una página: flexbox, grid, posiciones, degradados, giros, SVG. Lo que no tiene
  efecto, `preview` lo avisa.
- **Las imágenes y las letras van en la carpeta del diseño**, o en otra dentro de ella. No se descarga nada de internet, así que el diploma sale igual dentro de diez
  años.
- **No se ejecuta ningún programa**: nada de `<script>`.
- **La hoja no tiene márgenes**, y `<body>` la ocupa entera.

Las letras que ya están son Public Sans (normal y seminegrita) e Ibarra Real Nova (cursiva, seminegrita y negrita). Otra se añade con su fichero, si su licencia lo permite:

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
- **Que ocupe varias líneas**: deja sitio debajo, o coloca lo demás con flexbox para que baje.

Con el nombre de un curso pasa lo mismo.

## Lo que se comprueba

Antes de generar la primera credencial se miran **todos** los diplomas, porque una credencial sellada no se corrige. Con uno solo que esté mal no se genera ninguna:

- un texto que se sale de su sitio o de la página, o que tapa a otro, salvo que esté dentro de un `<svg>`;
- un dato vacío, o un nombre de dato que no existe;
- una imagen que falta, o una letra que no tiene ninguna fuente.

Se dice de quién es por su identificador, y nunca por su nombre:

```text
El diploma no queda bien con el diseño diseno/diploma.html:
- 0017-COM-1, 0017-COM-2: {{student}} no cabe en su sitio. Dale más espacio, o haz que se encoja: «white-space: nowrap; text-fit: shrink».
```

Lo que no se comprueba es si se lee bien. Un texto gris claro sobre blanco no da ningún error: míralo tú.

## Firmas, sellos y escudos

Se pueden poner como imágenes, pero **no valen nada**. Cualquiera puede copiar una firma dibujada, y quien la ve puede creer que es lo que demuestra que el
diploma es auténtico. Lo que lo demuestra es [el sello electrónico](seal.md) del fichero, que se comprueba en [un visor](verify.md).

Por eso conviene que el diseño lleve siempre `{{notice}}`, y que no tenga una firma ni un código QR que parezcan una garantía.
