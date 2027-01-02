# Propuesta

## Why

Una credencial con una nota equivocada, o de quien no era, vale para siempre: está sellada, la tiene el estudiante y cualquier visor dice que es auténtica.
La universidad no tiene forma de decir que ya no vale. Y si la credencial dice dónde preguntarlo, al verificarla se contesta que no se sabe.

## What Changes

- Al verificar una credencial que dice dónde mirar si está anulada, se mira (RF-VER-07). Una anulada no es válida.
- Una universidad puede elegir, en `kaducreds.json`, dónde va a publicar su lista de anuladas. Entonces cada credencial que genera lo dice, y tiene un sitio
  en la lista (RF-ANU-01).
- `kaducreds revoke` anula credenciales y sella la lista que hay que publicar.

Está terminado cuando una credencial que se ve como auténtica deja de serlo al publicar la lista, en el comando y en el visor, y cuando una lista que no es de
quien la emitió no cambia nada.

**Queda fuera:** publicar la lista, que es copiar un fichero en la web de la universidad; suspender y volver a dar por buena una credencial, aunque las de
otros emisores se entienden; y decir el motivo.

**Un límite que no depende de este proyecto:** el visor de Europass no mira si una credencial está anulada. En
[su documentación](https://code.europa.eu/qualifications-courses-and-credentials/european-digital-credentials/-/blob/master/edci-viewer/README.md), la Comisión dice que lo está haciendo.

**Descartado:**

- *Un servicio que conteste por cada credencial.* Hay que mantenerlo en marcha, y quien lo lleva sabe qué credencial mira cada uno.
- *Una lista de identificadores anulados.* Diría en público cuáles son.
- *Que todas las credenciales lleven el sitio de la lista sin pedirlo.* Su dirección es para siempre, y no se ha podido probar qué hace la cartera Europass
  con una así.

## Capabilities

### New Capabilities

- `revocation`: anular una credencial que ya está entregada.

### Modified Capabilities

- `verification`: se mira si está anulada.
- `viewer`: una anulada lo dice, y dice qué hacer.
- `delivery`: una anulada no se entrega.

## Impact

Una sección nueva en `kaducreds.json`, `status`, una orden nueva y un fichero que la universidad tiene que guardar, el registro. Quien no configure nada no nota
ningún cambio al generar.
