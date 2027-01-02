# Diseño

## Context

La librería ya lee y comprueba una credencial, y da un resultado con códigos, sin textos. Falta quien la sirva y quien la pinte.

## Goals / Non-Goals

**Goals:** que lo entienda quien no sabe qué es un sello; que aguante ficheros de desconocidos; que una universidad lo ponga con su imagen.

**Non-Goals:** ser una aplicación con cuentas, guardar credenciales, o emitirlas.

## Decisions

### Comprueba el servidor, y no el navegador

La librería usa Node.js, y comprobar un sello necesita las listas de confianza europeas y preguntar a las autoridades si el certificado sigue en vigor.
Esos servicios no contestan a una página web (no permiten CORS). La credencial viaja hasta el servidor de la universidad, se comprueba en memoria y se
olvida. La página lo dice antes de abrirla.

*Descartado:* comprobar en el navegador sólo lo que se puede. Diría «auténtica» sin saber si el certificado está revocado.

### Cada comprobación, en un hilo aparte

Un fichero de un desconocido puede ser cualquier cosa. En el hilo principal, uno que tarde deja la web sin responder a los demás. Hay dos hilos que
comprueban, una cola con un máximo, y un tiempo límite: si un hilo no acaba, se termina y se pone otro. Si falla, lo mismo.

### `node:http`, sin una biblioteca para servidores

Son cinco direcciones. Kadu Forms usa Fastify porque tiene decenas, con sesiones y permisos. Los ficheros de la página se leen al arrancar: sólo se
puede pedir lo que está en esa lista, y una ruta con `..` no lleva a ninguna parte.

### La lectura es aparte de la página

`src/reading` convierte la credencial en partes, campos y valores, en un idioma. No sabe nada de React ni de los textos de la página, y se prueba sin
navegador. Tiene una regla: lo que dice la credencial sale siempre en algún sitio. Lo que no se esperaba sale con el nombre que tiene en el modelo. Una
prueba recorre el ejemplo y comprueba que no falta nada.

### Una que no es válida se ve distinta entera

Lo que se comparte de una página es un trozo: una captura, una impresión. Si lo malo sólo se dijera arriba, bastaría con recortarlo. Por eso la marca
acompaña también al diploma y a los datos.

### React y Vite

Como Kadu Forms: quien conoce uno de los dos proyectos puede trabajar en el otro.

## Risks / Trade-offs

- [Alguien puede poner un visor falso que diga que todo es auténtico] → Ningún visor puede evitarlo. La guía dice que se publique en el dominio de la
  universidad, y la página dice de quién es.
- [La primera vez que se pide la lista de un país tarda medio minuto] → Se descarga al arrancar, y se renueva cada seis horas.
- [La credencial llega al servidor] → No se guarda ni se escribe en el registro; de un fallo sólo se anota dónde ha sido.
