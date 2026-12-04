# WebAPIs Frontend

Panel administrativo del sistema de automatización de blogs. Permite gestionar blogs, perfiles, secciones y publicaciones, generar y revisar el sitio, publicarlo y consultar las métricas. Usa React, TypeScript y Vite.

## Instalación local

Requisitos: una versión de Node.js compatible con Vite y npm. Inicia el CMS local y ejecuta desde la raíz del repositorio, en Bash:

```bash
npm ci
cp .env.example .env
npm run dev
```

Abre [el panel local](http://127.0.0.1:5173). Para comprobar TypeScript y compilar la distribución, ejecuta `npm run build`.

## Variables de entorno

`CMS_PROXY_ORIGIN` define el destino del proxy de desarrollo. Su valor predeterminado es `http://127.0.0.1:8000`. El CMS debe configurar `PANEL_ORIGIN` con la dirección desde la que abres el panel.

## Despliegue y comunicación

El [panel de producción](https://webapis-frontend.vercel.app/) se compila desde `main` en Vercel con el preset Vite y la salida `dist`. [vercel.json](vercel.json) envía `/api/v1/*` al CMS en `https://18.213.101.137`. El proxy permite que el navegador use un mismo origen para la sesión, CSRF y la vista previa. El panel habla con el CMS, que coordina Builder y Metrics. El blog público se publica en un proyecto separado.
