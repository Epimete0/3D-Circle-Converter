# Conversor público 3D Circle

Aplicación web estática para convertir imágenes y videos al formato `.BIN`
validado con el dispositivo 3D Circle. El procesamiento ocurre íntegramente en
el navegador; los archivos seleccionados no se cargan a ningún servidor.

## Uso local

Abre una terminal en esta carpeta y ejecuta:

```text
python -m http.server 4173
```

Después abre `http://localhost:4173` en Chrome o Edge.

## Pruebas

```text
node --test tests/*.test.mjs
```

El flujo completo del navegador también se comprueba con
`tests/browser_smoke.mjs`.

## Publicación

La carpeta es un sitio estático listo para Vercel. No necesita variables de
entorno, base de datos ni funciones de servidor.
