export const apiDocsHtml = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>API Encuentra Parking</title>
  <style>
    body { font-family: Manrope, Segoe UI, sans-serif; margin: 0; background: #f3f6fa; color: #122033; }
    main { max-width: 860px; margin: 0 auto; padding: 32px 20px 64px; }
    h1 { margin-bottom: 8px; }
    p, li { line-height: 1.5; }
    code { background: #e8f0fe; padding: 2px 6px; border-radius: 6px; }
    article { background: white; border-radius: 16px; padding: 16px 18px; margin: 12px 0; }
    strong { display: block; margin-bottom: 6px; }
  </style>
</head>
<body>
  <main>
    <h1>API Encuentra Parking</h1>
    <p>API REST del MVP. Autenticación sencilla: cabecera <code>X-Device-Id</code> con el identificador anónimo del dispositivo. No hay pagos, reservas ni ocupación en tiempo real.</p>
    <article><strong>POST /api/session</strong> Crea o recupera un usuario anónimo. Cuerpo: <code>{ "deviceId": "..." }</code>.</article>
    <article><strong>GET /api/me</strong> Perfil, zonas propias, insignias y personas ayudadas.</article>
    <article><strong>PATCH /api/me</strong> Actualiza rol y etiqueta. Cuerpo: <code>{ "role": "visitor|neighbor", "label": "0|ECO|C|B|none|unknown" }</code>.</article>
    <article><strong>GET /api/cities</strong> Ciudades disponibles. La semilla incluye Cartagena.</article>
    <article><strong>GET /api/zones</strong> Lista zonas. Query: <code>city</code>, <code>lat</code>, <code>lng</code>, <code>radius</code>, <code>noTimeLimit</code>, <code>label</code>, <code>mode=demo|real</code>.</article>
    <article><strong>GET /api/zones/:id</strong> Ficha de zona. Query opcional: <code>lat</code>, <code>lng</code>, <code>label</code>.</article>
    <article><strong>POST /api/zones</strong> Publica una zona amplia. JSON o multipart con foto opcional. Si la foto falla, la zona se publica igual.</article>
    <article><strong>POST /api/zones/:id/confirmations</strong> Confirma al llegar. Cuerpo: <code>{ "result": "yes" }</code> o <code>{ "result": "no", "reason": "lleno|pago|prohibido|otro" }</code>. Un no pasa la zona a revisión.</article>
    <article><strong>POST /api/zones/:id/reports</strong> Reporta un error. Cuerpo: <code>{ "text": "..." }</code>. La zona pasa a revisión.</article>
    <article><strong>GET /api/search</strong> Busca destinos. Query: <code>q</code>, <code>city</code>, <code>mode</code>.</article>
    <article><strong>POST /api/help-requests</strong> Pide ayuda a los vecinos cuando no hay zonas cerca.</article>
    <p>Estados de zona: <code>confirmed</code>, <code>stale</code> (más de 90 días) y <code>review</code>. La API nunca devuelve plazas libres.</p>
  </main>
</body>
</html>`;
