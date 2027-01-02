# Recursos

`programme.schema.json` es del proyecto: el esquema de los datos de un título, para los editores. Lo escribe una prueba.

## Ficheros de otros

**No tienen la licencia del proyecto, sino la suya.** Los de la Comisión Europea y el W3C están aquí para que ni validar ni generar una credencial
dependa de la red ni de que sus servidores funcionen, y las fuentes, para que el diploma sea igual en cualquier ordenador. Están tal como se descargaron, menos `vocabularies.json`, que es un extracto.

| Fichero | Qué es | De quién | Licencia |
|---|---|---|---|
| `edc-generic-full.rdf` | Las reglas SHACL de los vocabularios: qué valores admite cada propiedad. Versión 1.2.0 | [Unión Europea](http://data.europa.eu/snb/model/ap/edc-generic-full) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `edc-generic-no-cv.rdf` | Las reglas SHACL de las propiedades: cuáles hay, y cuántas veces. Versión 1.2.0 | [Unión Europea](http://data.europa.eu/snb/model/ap/edc-generic-no-cv) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `edc-ap-context.jsonld` | Qué significa cada propiedad (contexto JSON-LD) | [Unión Europea](https://github.com/european-commission-empl/European-Learning-Model) | [EUPL 1.2](https://eupl.eu/1.2/es/), la de su repositorio: el fichero no dice ninguna |
| `vc-v1.jsonld` | Lo mismo, de las credenciales verificables | [W3C](https://www.w3.org/2018/credentials/v1) | [W3C Software and Document License](https://www.w3.org/copyright/software-license-2023/) |
| `status-v1.jsonld` | Lo mismo, de las listas de credenciales anuladas | [W3C](https://www.w3.org/ns/credentials/status/v1) | [W3C Software and Document License](https://www.w3.org/copyright/software-license-2023/) |
| `vocabularies.json` | Los conceptos que cita una credencial, con su dirección y su nombre en castellano y en inglés. Lo escribe `scripts/update_vocabularies.ts` | [Unión Europea](https://op.europa.eu/en/web/eu-vocabularies) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `fonts/IbarraRealNova-*.ttf` | La letra de los nombres y los títulos del diploma. Versión 2.000 | [The Ibarra Real Nova Project Authors](https://github.com/googlefonts/ibarrareal) | [OFL 1.1](fonts/IbarraRealNova-OFL.txt) |
| `fonts/PublicSans-*.ttf` | La letra del resto. Versión 2.001 | [The Public Sans Project Authors](https://github.com/uswds/public-sans) | [OFL 1.1](fonts/PublicSans-OFL.txt) |
