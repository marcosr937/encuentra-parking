# Encuentra Parking

Aparca como si vivieras allí.

Los vecinos de cada ciudad comparten zonas amplias donde se puede aparcar gratis. Los visitantes consultan ese conocimiento local. La app **nunca promete plaza libre** y siempre muestra cuándo se confirmó cada dato.

## Requisitos

- Node.js 22 o superior (probado con Node 24)
- npm 11 o superior

La base de datos usa el SQLite incluido en Node (`node:sqlite`). No hace falta instalar Python ni compilar módulos nativos.

## Instalación

```bash
npm install
```

Copia `.env.example` a `.env` si quieres cambiar puertos o rutas. Los valores por defecto sirven para desarrollo local.

## Arranque en local

```bash
npm run dev
```

- App: [http://localhost:5173](http://localhost:5173)
- API: [http://localhost:3001](http://localhost:3001)
- Documentación de la API: [http://localhost:3001/api/docs](http://localhost:3001/api/docs)

La primera vez se crean los datos semilla de Cartagena.

Para regenerar solo la semilla de demostración:

```bash
npm run seed
```

## Variables de entorno

| Variable | Uso | Valor por defecto |
| --- | --- | --- |
| `PORT` | Puerto de la API | `3001` |
| `DATABASE_PATH` | Archivo SQLite | `./data/encuentra-parking.sqlite` |
| `UPLOAD_DIR` | Carpeta de fotos opcionales | `./uploads` |
| `CORS_ORIGIN` | Origen permitido | `http://localhost:5173` |
| `VITE_API_URL` | Prefijo de la API en el frontend | `/api` |

## Cómo usarla

1. Pulsa **Empezar**.
2. Elige **Estoy de visita** o **Vivo aquí**.
3. Indica la etiqueta ambiental o sáltate el paso.
4. Permite la ubicación o busca a mano.
5. En el mapa, busca un destino, abre una zona y pulsa **Cómo llegar**.
6. Cuando aparques, confirma si pudiste hacerlo.
7. En **Aportar**, marca una zona amplia, añade horarios y publica.
8. En **Perfil**, cambia rol o vehículo, revisa tus zonas e insignias y alterna el modo de datos.

El modo demostración está activo por defecto y muestra el aviso **Datos de demostración**. Incluye 6 zonas ficticias de Cartagena, una con dato antiguo y otra con un ejemplo de ZBE. Ese ejemplo no es una norma oficial de la ciudad.

El modo real usa la misma API, sin la semilla de demostración, y deja el esquema listo para más ciudades.

## API

Todas las rutas autenticadas usan la cabecera `X-Device-Id`.

- `POST /api/session`
- `GET /api/me`
- `PATCH /api/me`
- `GET /api/cities`
- `GET /api/zones`
- `GET /api/zones/:id`
- `POST /api/zones`
- `POST /api/zones/:id/confirmations`
- `POST /api/zones/:id/reports`
- `GET /api/search`
- `POST /api/help-requests`

## Tests

```bash
npm test
npx playwright install chromium
npm run test:e2e
```

Los tests de API cubren confirmaciones, revisión, datos antiguos y el rechazo de zonas demasiado pequeñas. Los tests e2e recorren los flujos A, B y C en un viewport móvil.

## Producción

```bash
npm run build
npm start
```

En producción la API sirve también la interfaz. El puerto lo marca `PORT`.

Para publicarla, crea un Web Service en Render desde este repositorio. El archivo `render.yaml` deja listos el plan gratuito, el comando de construcción y el de arranque.

## Fuera de alcance

No hay suscripciones, precios, pagos, reservas, navegación paso a paso ni plazas libres en tiempo real.
