# Decisiones

Cada una, con quién la tomó. Lo que aprobó la persona responsable, sólo ella lo cambia. Los motivos de un cambio de comportamiento están en
su [especificación](../../openspec/specs), y no aquí.

| N.º | Decisión | Por qué, y qué se descartó |
|---|---|---|
| D1 | **Las prácticas de [dev-with-agents](https://github.com/micaelgallego/dev-with-agents)**, con las opciones de `dev-with-agents.yaml`; aprobada por la persona responsable (31/12/2026) | Las mismas que en Kadu Forms. Quien llegue tiene que poder ver por qué cambió cada cosa y qué lo comprobó |
| D2 | **Entra todo el recorrido, y no sólo el sello**: del título y las notas a la credencial, su entrega y un visor; aprobada por la persona responsable (31/12/2026) | Es un conjunto de herramientas para emitir credenciales, donde cada una se puede usar sola. Descartado: publicar sólo la firma, que se queda corta para una universidad |
| D3 | **Licencia Apache 2.0**; aprobada por la persona responsable (31/12/2026) | Cualquier universidad o empresa puede usarlo, cambiarlo y construir encima. No se aceptan bibliotecas con licencia GPL, AGPL o similares |
| D4 | **Se reutiliza el código de un prototipo anterior**, pasado a TypeScript; aprobada por la persona responsable (31/12/2026) | Ya resolvía lo difícil: los bytes exactos de cada nivel del sello. Descartado: empezar de cero |
| D5 | **Todo lo que se lee, en castellano, y lo técnico, en inglés**; aprobada por la persona responsable (31/12/2026) | Como en Kadu Forms. Quien lo va a evaluar y usar habla castellano |
| D6 | **La Universidad de Ejemplo**, la misma en todas las herramientas de Kadu Labs; aprobada por la persona responsable (31/12/2026) | Se ve que no es real. Descartado: un nombre inventado que lo pareciera |
| D7 | **Un solo paquete, con la librería y el comando**; del agente (31/12/2026) | Quien instala el comando necesita la librería entera, y el comando sólo añade unos pocos ficheros. Descartado: tres paquetes, que obligan a publicar tres versiones a la vez |
| D8 | **Todo en TypeScript, sin Java**; del agente (31/12/2026) | El prototipo podía firmar también con la librería oficial, que es de Java. Aquí se queda en las pruebas, para comparar: así quien lo instala no necesita otra plataforma, y lo que se comprueba no depende sólo de nuestro código |
| D9 | **El nivel `LTA` si no se dice otro**; del agente (31/12/2026) | La Comisión pide `LT` o `LTA` para la cartera, y con `LTA` una credencial se puede comprobar cuando ya no exista quien dio el certificado. Descartado: `T`, el del prototipo, que tarda menos pero depende para siempre de un servicio de otros |
| D10 | **`sign` valida antes de sellar**; del agente (31/12/2026) | Un sello no se retira, y todavía no se pueden anular credenciales. Se puede saltar, a propósito, para hacer pruebas |
| D11 | **No se comprueba la firma de las listas de confianza**; del agente (31/12/2026) | Se confía en el HTTPS de quien las publica, y se dice. Descartado por ahora: comprobar su firma XAdES, que pide firma de XML y seguir los certificados que la Comisión va publicando para cambiarla |
| D12 | **Nada se sella ni se verifica con SHA-1**; del agente (31/12/2026) | Se pueden fabricar dos documentos con la misma huella. Sólo queda en la pregunta de OCSP, donde es un nombre y no una prueba, y es lo que entienden todos los servicios |
| D13 | **`n3` y las reglas europeas, sin `@zazuko/env-node`**; del agente (31/12/2026) | Una de sus dependencias no dice qué licencia tiene. Con `n3` y `rdf-validate-shacl` basta |
| D14 | **`pkcs11js` la instala quien la necesita**; del agente (31/12/2026) | Se compila en cada máquina, y casi nadie tiene un HSM. Si falta, el error dice cómo instalarla |
| D15 | **Los ficheros `.p12` se leen aquí**; del agente (31/12/2026) | Node.js los abre, pero no da la clave. Se admiten AES y 3DES. Descartado: `node-forge`, que trae su propia criptografía para lo que aquí son doscientas líneas |
| D16 | **Las reglas y los contextos europeos van dentro, sin cambios y con su licencia**; del agente (31/12/2026) | Validar no puede depender de que un servidor de la Comisión funcione. Uno de ellos, el contexto, es EUPL 1.2: se puede distribuir así, diciéndolo |
