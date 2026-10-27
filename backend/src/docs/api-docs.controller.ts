import { Controller, Get, Header } from '@nestjs/common';

import { buildOpenApiDocument } from './openapi.document.js';

@Controller('api/docs')
export class ApiDocsController {
  private readonly spec = buildOpenApiDocument();

  @Get('openapi.json')
  getOpenApiJson() {
    return this.spec;
  }

  @Get()
  @Header('Content-Type', 'text/html; charset=utf-8')
  getDocsHtml(): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Music Room API Documentation</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
  <style>
    body { margin: 0; background: #0f172a; color: #f8fafc; font-family: system-ui, -apple-system, sans-serif; }
    .topbar-banner { padding: 14px 24px; background: #1e293b; border-bottom: 1px solid #334155; display: flex; justify-content: space-between; align-items: center; }
    .topbar-banner a { color: #38bdf8; text-decoration: none; font-weight: 600; }
    #swagger-ui { background: #ffffff; color: #0f172a; min-height: 100vh; }
  </style>
</head>
<body>
  <div class="topbar-banner">
    <div><strong>Music Room API v1.0.0</strong> — REST &amp; Socket.IO (<code>/realtime</code>)</div>
    <div><a href="/api/docs/openapi.json" target="_blank">OpenAPI 3.0 JSON (/api/docs/openapi.json)</a></div>
  </div>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.onload = function () {
      if (window.SwaggerUIBundle) {
        window.SwaggerUIBundle({
          url: '/api/docs/openapi.json',
          dom_id: '#swagger-ui',
          deepLinking: true,
          persistAuthorization: true
        });
      }
    };
  </script>
</body>
</html>`;
  }
}
