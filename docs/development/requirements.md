# Requisitos

La única fuente de lo que tiene que hacer Kadu Creds. Los cambios citan los códigos, que no cambian ni se vuelven a usar.

## El recorrido

1. Una persona técnica prepara los datos de un título, o de una microcredencial suelta: sus microcredenciales, qué se aprende en ellas y cómo se evalúan.
2. Con las notas de una promoción, `kaducreds` genera una credencial por cada microcredencial superada, y otra por el título completo.
3. Las sella con el sello de la universidad.
4. Cada estudiante recibe las suyas, en su cartera Europass o por otra vía.
5. Quien recibe una la comprueba, y ve qué dice y quién la emitió.
6. Si una se emitió por error, la universidad la anula, y quien la comprueba lo sabe.

## Las etapas

| Etapa | Qué permite | Estado |
|---|---|---|
| 1 | Validar, sellar y verificar credenciales ya escritas | Terminada |
| 2 | Generarlas a partir de un título y sus notas, con el diploma y la imagen de cada universidad | Terminada |
| 3 | Leer el título de un documento de Word, y dejar las credenciales en la cartera Europass | Terminada |
| 4 | Verlas y comprobarlas en una página web de la universidad | Terminada |
| 5 | Emitir cualquier credencial del modelo europeo, escrita a mano o con otro programa | Terminada |

## Etapa 1: validar, sellar y verificar

| Requisito | Qué |
|---|---|
| RF-VAL-01 | Validar una credencial con las reglas de la Comisión Europea, sin conexión, y decir en castellano qué propiedad falla, por qué y dónde |
| RF-SEL-01 | Sellar en el formato que usa Europass (JAdES), en los niveles B, T, LT y LTA |
| RF-SEL-02 | Usar la clave donde esté: un fichero `.p12`, un token o HSM, o un prestador de firma remota |
| RF-SEL-03 | No sellar lo que está mal: una credencial que no es válida, la de otra organización, o con un certificado revocado |
| RF-SEL-04 | Sellar muchas credenciales de una vez, sin que una que falla impida las demás |
| RF-SEL-05 | Probarlo todo sin certificado, con un sello que se crea solo y que no se puede confundir con uno real |
| RF-VER-01 | Comprobar que nadie ha cambiado una credencial desde que se selló |
| RF-VER-02 | Decir si el certificado es de confianza, con las listas europeas o con las autoridades que se elijan |
| RF-VER-03 | Tener en cuenta cuándo se selló: un certificado que caduca o se revoca después no invalida lo que ya selló |
| RF-VER-04 | Comprobar que quien la emite es quien la sella |
| RF-VER-05 | Distinguir lo que está mal de lo que no se ha podido comprobar |
| RF-VER-06 | Verificar sin conexión lo que lleve dentro todo lo necesario |
| RF-VER-07 | Preguntar a quien la emitió si la ha anulado, y no creer a nadie más |
| RF-USO-01 | Usarlo como comando y como librería, con los mismos resultados, y con respuestas que otro programa pueda leer |

## Etapa 2: del título y las notas a la credencial

| Requisito | Qué |
|---|---|
| RF-GEN-01 | Comprobar los datos de un título y sus notas, y decir qué está mal, en qué línea y cómo se corrige |
| RF-GEN-02 | Calcular qué ha superado cada estudiante |
| RF-GEN-03 | Generar una credencial por cada microcredencial superada y otra por el título, enlazadas entre sí |
| RF-GEN-04 | Diploma en imagen, dentro de la credencial, y en PDF |
| RF-GEN-05 | El nombre, el logotipo y dos colores de cada universidad son una opción, con los mismos nombres que en Kadu Forms. Con ellos se hace todo el diploma |
| RF-GEN-06 | Una microcredencial suelta, que no es parte de ningún título |
| RF-GEN-07 | Comprobar que lo que un título dice de ESCO es lo que dice ESCO. Se puede desactivar, y después de la primera vez funciona sin conexión |
| RF-GEN-08 | Cada universidad puede poner su portada, la primera página del diploma, con HTML y CSS. Hay varias de ejemplo, de estilos distintos. Se comprueban todas antes de generar la primera |
| RF-GEN-09 | Ver en un PDF cómo queda el diploma de un título, de una credencial o de un modelo, también con un nombre muy largo |
| RF-GEN-10 | Añadir a un título, a cada microcredencial y a cada estudiante los datos que quiera la universidad y que el modelo europeo no tiene, tantos como haga falta |

## Etapas 3 y 4

| Requisito | Qué |
|---|---|
| RF-IMP-01 | Leer los datos de un título de un documento de Word con una plantilla conocida, y decir qué falta |
| RF-ENT-01 | Dejar una credencial en la cartera Europass de un estudiante |
| RF-ANU-01 | Anular una credencial que ya está entregada, sin decir en público de quién es. Lo elige cada universidad antes de emitirla |
| RF-VIS-01 | Una página web, con la imagen de la universidad, donde cualquiera abre una credencial, la lee y ve si es auténtica |
| RF-VIS-02 | Una credencial que no es válida no puede parecerlo, tampoco en una captura de un trozo de la página ni impresa |
| RF-VIS-03 | Abrir en el visor una credencial desde una dirección, sin tener el fichero. Sólo de las webs que elija la universidad |

## Etapa 5: credenciales propias

| Requisito | Qué |
|---|---|
| RF-LIB-01 | Completar antes de sellarla una credencial hecha con otro programa, con lo que exige el modelo europeo y no depende de lo que acredita. Decir qué se ha puesto, y no cambiar nada de lo que tiene |
| RF-LIB-02 | Dibujar el diploma de cualquier credencial del modelo europeo, también con datos que no son del modelo |
| RF-LIB-03 | Verla antes de sellarla, tal como va a quedar |
| RF-LIB-04 | Poder anularla como las que se generan aquí |
| RF-LIB-05 | Emitir muchas iguales con un modelo y una tabla, sin escribir una por persona. Ninguna puede llevar los datos de otra |

## Lo que se exige siempre

| Requisito | Qué |
|---|---|
| RNF-01 | Ninguna credencial, ni los datos de un estudiante, sale de la máquina donde se ejecuta, salvo al dejarla en su cartera |
| RNF-02 | Para cualquier universidad: ninguna referencia a una concreta en el código |
| RNF-03 | Los secretos no están nunca en un fichero de configuración, en un error ni en lo que se escribe |
| RNF-04 | Lo que se sella lo acepta la librería oficial de la Comisión Europea, y lo que sella ella se acepta aquí. Se comprueba con cada cambio |
| RNF-05 | Sólo bibliotecas con licencias compatibles con Apache 2.0 |
| RNF-06 | La página web la puede usar cualquier persona: WCAG 2.2 en el nivel AA, con el teclado, con un lector de pantalla y en un móvil de 320 píxeles de ancho |
