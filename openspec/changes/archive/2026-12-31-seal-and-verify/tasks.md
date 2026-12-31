# Tareas

## 1. El modelo

- [x] 1.1 Validar con las reglas europeas, sin conexión; pruebas con la credencial de ejemplo, con una a la que le falta algo, con una
      propiedad desconocida y con un contexto de otro sitio
- [x] 1.2 Comparar quién dice que la emite con el certificado; prueba con otra organización

## 2. El sello

- [x] 2.1 Una autoridad de prueba con sus servicios, para no depender de la red
- [x] 2.2 Los cuatro niveles, con RSA y ECDSA; pruebas de cada uno, y de que cualquier cambio lo rompe
- [x] 2.3 Sellos de tiempo y revocación; pruebas con respuestas de otra pregunta, caducadas, de otra autoridad y de quien no tiene permiso
- [x] 2.4 Las claves en un fichero, un dispositivo o un prestador; pruebas con `.p12` de OpenSSL y con un prestador simulado

## 3. La confianza

- [x] 3.1 Las listas europeas, con su copia en disco; pruebas con una lista inventada, con una que no responde y con una sin HTTPS
- [x] 3.2 El camino hasta alguien de confianza; prueba con el sello falso hecho con un certificado personal, que falla si se quita la
      comprobación
- [x] 3.3 La fecha, la caducidad y la revocación en el momento de sellar; pruebas de antes y después

## 4. Con programas de otros

- [x] 4.1 La librería oficial de la Comisión acepta nuestros sellos, y nosotros los suyos, en todos los niveles
- [x] 4.2 El paquete, instalado en un contenedor, sella con una clave que está en un HSM simulado

## 5. Alrededor

- [x] 5.1 El comando; pruebas de cada orden, de cada error de uso y de los códigos con los que termina
- [x] 5.2 Al quitar cada comprobación de seguridad, una prueba falla
- [x] 5.3 README, guías para sellar, comprobar y usar la librería, y arquitectura
