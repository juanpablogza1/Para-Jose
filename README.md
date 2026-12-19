# Tubo MX

App privada. El contenido está cifrado con AES-256-GCM y solo se abre en el navegador con usuario y contraseña.

**Abrir:** https://juanpablogza1.github.io/Para-Jose/

## Cómo funciona

- `index.html` pide usuario y contraseña. Con PBKDF2-SHA256 de 600,000 vueltas saca una llave que abre la llave de datos guardada en `llave.json`. Con esa llave descifra `app.bin`.
- `app.bin` trae el código y los datos de la app. `historial.bin` guarda, cifrado, el historial anterior de este repositorio.
- `llave.html` sirve para crear el usuario y para dar acceso a una sesión nueva de Claude sin compartir la contraseña.
- Queda abierto solo lo que no es privado: el mapa base (`js/geo.js`), las librerías (`vendor/`), las fuentes y los iconos.

## Editar en una sesión de Claude

1. `node herramientas/cifrado.mjs sesion` imprime un enlace. El dueño lo abre, escribe su usuario y contraseña y pega en el chat el código que aparece.
2. `node herramientas/cifrado.mjs abrir 'TMX1.…'` descifra la app en `fuente/`.
3. Edita `fuente/`, sube `VERSION` en `fuente/js/app.js` y corre `node herramientas/cifrado.mjs cerrar`.
4. Sube solo lo cifrado. `fuente/` y `.llave/` están en `.gitignore` y nunca deben subirse.
