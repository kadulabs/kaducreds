# Propuesta

## Why

Un fichero de 200 kB, con 3.000 objetos uno dentro de otro, hace fallar las bibliotecas que leen el modelo europeo. `validate` y `verify` acaban con un
error interno, y un programa que use la librería puede quedarse esperando una respuesta que no llega. Una página que comprueba lo que le envía
cualquiera (RF-VIS-01) se pararía con unos pocos.

Una credencial de verdad tiene menos de veinte niveles. Con 400 todavía funciona, y con 1.000 ya falla.

## What Changes

- Un fichero con más de 100 niveles no se lee, y el error dice por qué (RF-VAL-01).

Está terminado cuando un fichero así da un error claro en el acto, también si va dentro de un sello.

**Queda fuera:** el tamaño del fichero. Lo limita quien lo recibe, y uno de diez megas se comprueba en dos segundos.

**Descartado:** *ampliar la memoria de Node.js*, que sólo cambia cuántos niveles hacen falta.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `validation`: lo que tiene demasiados niveles no se lee.

## Impact

Un código de error nuevo, `credential-too-deep`. Ninguna credencial de verdad se acerca al límite.
