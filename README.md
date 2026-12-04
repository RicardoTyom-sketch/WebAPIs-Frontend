# Panel editorial

React, TypeScript y Vite. El panel trabaja mediante el origen del CMS para iniciar sesión, editar Markdown, recuperar un borrador local, guardar portada y landing, generar, revisar el sitio, subirlo y consultar analíticas.

**Nuevo blog** está disponible desde el selector. **Configuración** edita nombre, descripción y fotografía. **Landing** edita el titular, el resumen personal o profesional y las secciones. El selector mantiene el blog activo al recargar la pestaña. **Publicación** puede recuperar la última URL publicada aunque se haya cerrado la vista previa.

## Local

`npm ci` instala dependencias. `npm run dev` arranca con proxy al CMS local. `npm run build` comprueba TypeScript y genera `dist`. Copia `.env.example` a `.env` para señalar otro CMS de desarrollo. El valor predeterminado es `http://127.0.0.1:8000`. Usa [http://127.0.0.1:5173](http://127.0.0.1:5173) como origen local del panel.

En **Mis blogs**, crea o selecciona el sitio. **Perfil** administra presentación, formación, foto y contactos. **Secciones** organiza el portafolio. **Publicaciones** conserva los estados y permite recuperar un borrador en ese navegador. **Vista previa** genera el sitio. **Publicación** ofrece el botón **Subir**, informa del resultado y diferencia el enlace local del destino de Vercel.

## Vercel

Importa este repositorio como proyecto del panel cuando haya autorización. Usa el preset Vite y construye `dist`. Sustituye `cms.example.invalid` en `vercel.json` por el origen HTTPS público del CMS en EC2 o en el alojamiento elegido. Establece en el CMS el origen HTTPS exacto del panel. El rewrite conserva un único origen para la cookie, las escrituras con CSRF y la vista previa. Mantén el blog público como proyecto independiente.

Los cambios de contenido se guardan explícitamente en PostgreSQL. El editor guarda en segundo plano una copia de recuperación de texto en el navegador. La copia se elimina al guardar en el CMS o al descartarla. Las portadas se guardan después de crear la entrada.
