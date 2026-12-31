# Propuesta

## Why

Una universidad que quiera emitir credenciales digitales europeas tiene hoy el emisor web de la Comisión Europea, donde cada título y cada
grupo de estudiantes se prepara y se sella a mano desde el navegador, y que no se puede usar desde otra aplicación. Para emitir las de una
promoción a partir de sus actas hacen falta piezas que se puedan automatizar.

La que no se puede dejar para después es el sello. Si está mal, la credencial no vale; si se verifica mal, vale una falsa. Es la primera
etapa del [orden de trabajo](../../../../docs/development/requirements.md#las-etapas).

Un prototipo anterior ya lo hacía. Al revisarlo para pasarlo aquí aparecieron dos cosas que obligan a algo más que traducirlo:

- **Daba por bueno el sello de una universidad fabricado con un certificado personal.** Seguía el camino hasta una autoridad de confianza sin
  mirar que cada paso fuera de una autoridad.
- **Sellaba cualquier JSON**, aunque no fuera una credencial o dijera que la emitía otra organización.

## What Changes

- `validate` dice si una credencial cumple el modelo europeo, y qué falla y dónde (RF-VAL-01).
- `sign` la sella en los cuatro niveles de JAdES (RF-SEL-01), con la clave en un fichero, un dispositivo o un prestador (RF-SEL-02). Antes
  comprueba lo que después no tiene arreglo (RF-SEL-03), y puede con muchas (RF-SEL-04).
- `verify` responde si es auténtica, si no lo es o si no se ha podido saber (RF-VER-01 a 06).
- `test-seal` crea un sello sin valor, para probar lo demás sin pedir nada a nadie (RF-SEL-05).
- Todo se puede usar también como librería (RF-USO-01).

Está terminado cuando alguien clona el repositorio y, sin certificado ni cuenta en ningún sitio, sella la credencial de ejemplo, la verifica,
le cambia una letra y ve que ya no vale; y cuando la librería oficial de la Comisión acepta lo que se sella aquí, y al revés (RNF-04).

**Queda fuera:** generar las credenciales, que es la etapa 2; preguntar si están anuladas (RF-VER-07), porque falta decidir cómo se
hará al emitirlas; y comprobar la firma de las listas de confianza (decisión D11).

**Descartado:**

- *Llamar a la librería oficial, que está en Java.* Obligaría a instalar otra plataforma. Se usa en las pruebas, que es donde más vale: es
  otro programa, escrito por otros, el que dice si está bien.
- *Dar por buena una credencial cuando un servicio no responde.* Es cómodo, y es justo lo que haría quien quisiera colar una falsa.
- *Sellar y validar después.* El sello ya estaría hecho, y tendría la fecha de un tercero.

## Capabilities

### New Capabilities

- `validation`: si una credencial cumple el modelo europeo, y qué le falta.
- `sealing`: poner el sello de una universidad a una credencial, con la clave donde esté.
- `verification`: si una credencial es auténtica y se puede confiar en quien la emite.
- `command`: cómo se usa todo desde un terminal o desde otro programa.

### Modified Capabilities

Ninguna.

## Impact

Un paquete nuevo, `packages/kaducreds`, y las pruebas con otros programas, en `tests/interop`, que necesitan Docker. Hay trece bibliotecas
en producción, con licencias compatibles; la lista y sus motivos están en
[la arquitectura](../../../../docs/development/architecture.md#las-bibliotecas).
