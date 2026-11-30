import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import type { Express, Request, Response } from 'express';
import { AUTH_HTTP } from '../common/auth/auth.constants';
import {
  OPENAPI_METADATA,
  OPENAPI_ROUTES,
  OPENAPI_TAGS,
  REDOC_AUTH_FIELD,
  REDOC_PROTECTED_PATH_PREFIX,
  REDOC_SANDBOX_SCENARIOS,
  REDOC_UI_CONFIG,
} from './openapi.constants';

/**
 * Construye el documento HTML5 que renderiza Redoc con tema Monetix, pruebas editables tipo Postman
 * montadas en la columna derecha de cada endpoint en escritorio y drawer únicamente en móviles.
 *
 * @param document - Especificación OpenAPI generada por NestJS para renderizado inmediato.
 * @returns Plantilla HTML lista para servirse en `GET /docs`.
 */
function buildRedocHtml(document: OpenAPIObject): string {
  const serializedOptions = JSON.stringify(REDOC_UI_CONFIG.OPTIONS);
  const serializedSpec = JSON.stringify(document).replace(/</g, '\\u003c');
  const scenariosWithAuth = REDOC_SANDBOX_SCENARIOS.map((scenario) =>
    scenario.pathTemplate.startsWith(REDOC_PROTECTED_PATH_PREFIX)
      ? { ...scenario, fields: [REDOC_AUTH_FIELD, ...scenario.fields] }
      : scenario,
  );
  const serializedScenarios = JSON.stringify(scenariosWithAuth).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${REDOC_UI_CONFIG.PAGE_TITLE}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="${REDOC_UI_CONFIG.FONTS_URL}" rel="stylesheet" />
    <style>
      html, body {
        margin: 0;
        padding: 0;
        background: #ffffff;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        -webkit-font-smoothing: antialiased;
      }
      .monetix-banner {
        position: sticky;
        top: 0;
        z-index: 900;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 24px;
        background: linear-gradient(90deg, #0B1221 0%, #111D35 100%);
        color: #F8FAFC;
        border-bottom: 1px solid rgba(45, 212, 191, 0.25);
        font-size: 13px;
      }
      .monetix-banner strong {
        color: #2DD4BF;
        letter-spacing: 0.03em;
      }
      .monetix-banner-actions {
        display: flex;
        align-items: center;
        gap: 14px;
      }
      .monetix-banner a {
        color: #94A3B8;
        text-decoration: none;
        font-family: 'JetBrains Mono', monospace;
        font-size: 12px;
      }
      .monetix-banner a:hover {
        color: #2DD4BF;
      }
      .monetix-test-trigger {
        display: none !important;
        background: #0F766E;
        color: #F8FAFC;
        border: 1px solid #2DD4BF;
        border-radius: 8px;
        padding: 7px 14px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.15s ease;
      }
      .monetix-test-trigger:hover {
        background: #115E59;
      }
      .inline-tester-wrap {
        margin-top: 20px;
        padding-top: 16px;
        border-top: 1px solid rgba(45, 212, 191, 0.25);
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .inline-tester-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .inline-tester-heading {
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: #2DD4BF;
        margin: 0;
      }
      .btn-toggle-all {
        background: transparent;
        color: #94A3B8;
        border: 1px solid #334155;
        border-radius: 6px;
        padding: 3px 8px;
        font-size: 11px;
        cursor: pointer;
      }
      .btn-toggle-all:hover {
        color: #2DD4BF;
        border-color: #2DD4BF;
      }
      @media (max-width: 1023px) {
        .monetix-test-trigger {
          display: inline-flex !important;
          align-items: center;
          gap: 6px;
        }
        .inline-tester-wrap {
          display: none !important;
        }
      }
      .sandbox-backdrop {
        display: none;
        position: fixed;
        inset: 0;
        background: rgba(11, 18, 33, 0.65);
        z-index: 1000;
        justify-content: flex-end;
      }
      .sandbox-backdrop.open {
        display: flex;
      }
      .sandbox-drawer {
        width: min(680px, 100vw);
        height: 100vh;
        background: #0B1221;
        color: #E2E8F0;
        display: flex;
        flex-direction: column;
        border-left: 1px solid rgba(45, 212, 191, 0.25);
        box-shadow: -12px 0 40px rgba(0, 0, 0, 0.45);
      }
      .sandbox-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 16px 20px;
        border-bottom: 1px solid #1E293B;
      }
      .sandbox-header h2 {
        margin: 0;
        font-size: 16px;
        color: #F8FAFC;
      }
      .sandbox-close {
        background: transparent;
        border: 1px solid #334155;
        color: #CBD5E1;
        border-radius: 6px;
        padding: 4px 10px;
        cursor: pointer;
      }
      .sandbox-body {
        overflow-y: auto;
        padding: 16px 20px 32px;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .scenario-card {
        background: #111D35;
        border: 1px solid #1E293B;
        border-radius: 10px;
        padding: 12px 14px;
      }
      .scenario-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .scenario-title-wrap {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        cursor: pointer;
        user-select: none;
      }
      .btn-collapse {
        background: transparent;
        color: #94A3B8;
        border: 1px solid #334155;
        border-radius: 6px;
        width: 26px;
        height: 26px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        cursor: pointer;
      }
      .btn-collapse:hover {
        color: #2DD4BF;
        border-color: #2DD4BF;
      }
      .scenario-collapsible {
        margin-top: 8px;
      }
      .scenario-card.collapsed .scenario-collapsible {
        display: none;
      }
      .scenario-badge {
        font-family: 'JetBrains Mono', monospace;
        font-size: 11px;
        font-weight: 600;
        padding: 2px 8px;
        border-radius: 999px;
      }
      .badge-success { background: rgba(5, 150, 105, 0.2); color: #34D399; border: 1px solid #059669; }
      .badge-info { background: rgba(2, 132, 199, 0.2); color: #38BDF8; border: 1px solid #0284C7; }
      .badge-warn { background: rgba(217, 119, 6, 0.2); color: #FBBF24; border: 1px solid #D97706; }
      .badge-error { background: rgba(220, 38, 38, 0.2); color: #F87171; border: 1px solid #DC2626; }
      .scenario-title {
        font-size: 13px;
        font-weight: 600;
        color: #F8FAFC;
      }
      .scenario-desc {
        margin: 6px 0 10px;
        font-size: 12px;
        color: #94A3B8;
      }
      .scenario-actions {
        display: flex;
        gap: 8px;
        flex-shrink: 0;
      }
      .btn-run {
        background: #0F766E;
        color: #F8FAFC;
        border: 1px solid #2DD4BF;
        border-radius: 8px;
        padding: 6px 12px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.15s ease;
      }
      .btn-run:hover {
        background: #115E59;
      }
      .btn-run:disabled {
        opacity: 0.55;
        cursor: wait;
      }
      .btn-copy {
        background: #1E293B;
        color: #CBD5E1;
        border: 1px solid #334155;
        border-radius: 8px;
        padding: 6px 10px;
        font-size: 12px;
        cursor: pointer;
      }
      .fields-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
        margin-bottom: 10px;
      }
      .field-item {
        display: flex;
        flex-direction: column;
        gap: 3px;
      }
      .field-item label {
        font-family: 'JetBrains Mono', monospace;
        font-size: 10.5px;
        color: #94A3B8;
      }
      .field-item input {
        background: #070D19;
        color: #F8FAFC;
        border: 1px solid #334155;
        border-radius: 6px;
        padding: 6px 8px;
        font-family: 'JetBrains Mono', monospace;
        font-size: 11.5px;
        outline: none;
      }
      .field-item input:focus {
        border-color: #2DD4BF;
      }
      .code-block {
        background: #070D19;
        border: 1px solid #1E293B;
        border-radius: 8px;
        padding: 10px;
        font-family: 'JetBrains Mono', monospace;
        font-size: 11.5px;
        color: #CBD5E1;
        overflow-x: auto;
        white-space: pre-wrap;
        word-break: break-word;
        margin: 0;
      }
      .result-box {
        margin-top: 10px;
        display: none;
      }
      .result-box.visible {
        display: block;
      }
      .result-meta {
        font-family: 'JetBrains Mono', monospace;
        font-size: 11px;
        color: #2DD4BF;
        margin-bottom: 6px;
      }
    </style>
  </head>
  <body>
    <header class="monetix-banner">
      <div><strong>MONETIX</strong> &middot; Payments Core API v${OPENAPI_METADATA.VERSION} &middot; PCI-DSS v4.0.1</div>
      <div class="monetix-banner-actions">
        <button id="open-sandbox-btn" class="monetix-test-trigger" type="button">&#9654; Probar API en vivo (cURL)</button>
        <a href="${OPENAPI_ROUTES.SPEC_JSON}" target="_blank" rel="noopener noreferrer">${OPENAPI_ROUTES.SPEC_JSON}</a>
      </div>
    </header>

    <div id="redoc-container"></div>

    <div id="sandbox-backdrop" class="sandbox-backdrop" role="dialog" aria-modal="true">
      <aside class="sandbox-drawer">
        <div class="sandbox-header">
          <h2>&#9654; Monetix Live Sandbox Tester</h2>
          <button id="close-sandbox-btn" class="sandbox-close" type="button">Cerrar &#10005;</button>
        </div>
        <div id="sandbox-scenarios" class="sandbox-body"></div>
      </aside>
    </div>

    <script src="${REDOC_UI_CONFIG.BUNDLE_URL}"></script>
    <script>
      window.addEventListener('DOMContentLoaded', function () {
        const scenarios = ${serializedScenarios};
        const origin = window.location.origin;
        const paymentIdInputs = [];

        const backdrop = document.getElementById('sandbox-backdrop');
        const drawerContainer = document.getElementById('sandbox-scenarios');
        document.getElementById('open-sandbox-btn').addEventListener('click', function () {
          backdrop.classList.add('open');
        });
        document.getElementById('close-sandbox-btn').addEventListener('click', function () {
          backdrop.classList.remove('open');
        });
        backdrop.addEventListener('click', function (ev) {
          if (ev.target === backdrop) backdrop.classList.remove('open');
        });

        function buildRequestFromValues(sc, values) {
          let path = sc.pathTemplate;
          const headers = {};
          const bodyPairs = [];

          sc.fields.forEach(function (field) {
            const val = (values[field.key] ?? '').trim();
            if (field.location === 'path') {
              path = path.replace('{' + field.key + '}', encodeURIComponent(val));
            } else if (field.location === 'header') {
              if (val.length > 0) headers[field.key] = val;
            } else if (field.location === 'body') {
              if (field.isRawJsonNumber) {
                bodyPairs.push(JSON.stringify(field.key) + ':' + (val.length > 0 ? val : '0'));
              } else {
                bodyPairs.push(JSON.stringify(field.key) + ':' + JSON.stringify(val));
              }
            }
          });

          const rawBody = bodyPairs.length > 0 ? '{' + bodyPairs.join(',') + '}' : undefined;
          if (rawBody) headers['Content-Type'] = 'application/json';

          const lines = ['curl -i -X ' + sc.method + ' ' + origin + path];
          Object.keys(headers).forEach(function (hk) {
            lines.push('  -H "' + hk + ': ' + headers[hk] + '"');
          });
          if (rawBody) {
            lines.push("  -d '" + rawBody + "'");
          }

          return {
            url: origin + path,
            headers: headers,
            rawBody: rawBody,
            curl: lines.join(' \\\\\\n'),
          };
        }

        function createScenarioCard(sc, startCollapsed) {
          const card = document.createElement('div');
          card.className = startCollapsed ? 'scenario-card collapsed' : 'scenario-card';

          const values = {};
          sc.fields.forEach(function (f) {
            values[f.key] = f.defaultValue;
          });

          card.innerHTML =
            '<div class="scenario-top">' +
              '<div class="scenario-title-wrap">' +
                '<button class="btn-collapse" type="button" title="Expandir / Colapsar">' + (startCollapsed ? '▸' : '▾') + '</button>' +
                '<span class="scenario-badge badge-' + sc.badgeType + '">' + sc.expectedStatus + '</span>' +
                '<span class="scenario-title">' + sc.title + '</span>' +
              '</div>' +
              '<div class="scenario-actions">' +
                '<button class="btn-copy" type="button">Copiar cURL</button>' +
                '<button class="btn-run" type="button">&#9654; Test</button>' +
              '</div>' +
            '</div>' +
            '<div class="scenario-collapsible">' +
              '<p class="scenario-desc">' + sc.description + '</p>' +
              '<div class="fields-grid"></div>' +
              '<pre class="code-block curl-preview"></pre>' +
              '<div class="result-box">' +
                '<div class="result-meta"></div>' +
                '<pre class="code-block result-json"></pre>' +
              '</div>' +
            '</div>';

          const titleWrap = card.querySelector('.scenario-title-wrap');
          const collapseBtn = card.querySelector('.btn-collapse');
          const fieldsGrid = card.querySelector('.fields-grid');
          const curlEl = card.querySelector('.curl-preview');
          const copyBtn = card.querySelector('.btn-copy');
          const runBtn = card.querySelector('.btn-run');
          const resultBox = card.querySelector('.result-box');
          const resultMeta = card.querySelector('.result-meta');
          const resultJson = card.querySelector('.result-json');

          function setCollapsed(collapsed) {
            card.classList.toggle('collapsed', collapsed);
            collapseBtn.textContent = collapsed ? '▸' : '▾';
          }

          titleWrap.addEventListener('click', function () {
            setCollapsed(!card.classList.contains('collapsed'));
          });

          function refreshCurl() {
            curlEl.textContent = buildRequestFromValues(sc, values).curl;
          }

          sc.fields.forEach(function (field) {
            const item = document.createElement('div');
            item.className = 'field-item';
            const label = document.createElement('label');
            label.textContent = field.label;
            const input = document.createElement('input');
            input.type = 'text';
            input.value = field.defaultValue;
            input.addEventListener('input', function () {
              values[field.key] = input.value;
              refreshCurl();
            });
            if (sc.id === 'payment-get-by-id' && field.key === 'id') {
              paymentIdInputs.push({ input: input, values: values, refresh: refreshCurl });
            }
            item.appendChild(label);
            item.appendChild(input);
            fieldsGrid.appendChild(item);
          });

          refreshCurl();

          copyBtn.addEventListener('click', function () {
            navigator.clipboard.writeText(curlEl.textContent);
            copyBtn.textContent = 'Copiado ✓';
            setTimeout(function () { copyBtn.textContent = 'Copiar cURL'; }, 1400);
          });

          runBtn.addEventListener('click', async function () {
            setCollapsed(false);
            const req = buildRequestFromValues(sc, values);
            curlEl.textContent = req.curl;

            runBtn.disabled = true;
            runBtn.textContent = 'Ejecutando...';
            const startedAt = performance.now();

            try {
              const res = await fetch(req.url, {
                method: sc.method,
                headers: req.headers,
                body: req.rawBody,
              });
              const elapsed = Math.round(performance.now() - startedAt);
              const text = await res.text();
              let formatted = text;
              try {
                const parsed = JSON.parse(text);
                formatted = JSON.stringify(parsed, null, 2);
                if (parsed && typeof parsed.id === 'string' && sc.method === 'POST') {
                  paymentIdInputs.forEach(function (ref) {
                    ref.input.value = parsed.id;
                    ref.values.id = parsed.id;
                    ref.refresh();
                  });
                }
              } catch (_e) {}

              const replayed = res.headers.get('x-idempotency-replayed');
              const respTrace = res.headers.get('x-trace-id') || values['x-trace-id'] || '';
              resultMeta.textContent =
                'HTTP ' + res.status + ' · ' + elapsed + 'ms' +
                (respTrace ? ' · x-trace-id: ' + respTrace : '') +
                (replayed ? ' · X-Idempotency-Replayed: ' + replayed : '');
              resultJson.textContent = formatted;
              resultBox.classList.add('visible');
            } catch (err) {
              resultMeta.textContent = 'Error de red (verifica que el servidor esté encendido)';
              resultJson.textContent = String(err);
              resultBox.classList.add('visible');
            } finally {
              runBtn.disabled = false;
              runBtn.textContent = '▶ Test';
            }
          });

          return card;
        }

        function findRightDarkPanel(section) {
          const candidates = Array.from(section.querySelectorAll('div'));
          for (let i = 0; i < candidates.length; i += 1) {
            const el = candidates[i];
            if (window.getComputedStyle(el).backgroundColor === 'rgb(15, 23, 42)') {
              return el;
            }
          }
          if (section.children && section.children.length >= 2) {
            return section.children[section.children.length - 1];
          }
          return section;
        }

        function mountInlineSectionTesters() {
          const grouped = {};
          scenarios.forEach(function (sc) {
            if (!grouped[sc.operationId]) grouped[sc.operationId] = [];
            grouped[sc.operationId].push(sc);
          });

          Object.keys(grouped).forEach(function (opId) {
            const section =
              document.querySelector('[data-section-id="operation/' + opId + '"]') ||
              document.getElementById('operation/' + opId);
            if (!section || section.querySelector('.inline-tester-wrap')) return;

            const rightPanel = findRightDarkPanel(section);

            const wrap = document.createElement('div');
            wrap.className = 'inline-tester-wrap';

            const headerBar = document.createElement('div');
            headerBar.className = 'inline-tester-header';

            const firstScenario = grouped[opId][0];
            const heading = document.createElement('div');
            heading.className = 'inline-tester-heading';
            heading.textContent =
              '▶ Pruebas en vivo · ' + firstScenario.method + ' ' + firstScenario.pathTemplate;

            const toggleAllBtn = document.createElement('button');
            toggleAllBtn.className = 'btn-toggle-all';
            toggleAllBtn.type = 'button';
            toggleAllBtn.textContent = 'Expandir todo';

            headerBar.appendChild(heading);
            headerBar.appendChild(toggleAllBtn);
            wrap.appendChild(headerBar);

            const cards = [];
            grouped[opId].forEach(function (sc, idx) {
              const card = createScenarioCard(sc, idx > 0);
              cards.push(card);
              wrap.appendChild(card);
            });

            let allExpanded = false;
            toggleAllBtn.addEventListener('click', function () {
              allExpanded = !allExpanded;
              cards.forEach(function (c) {
                c.classList.toggle('collapsed', !allExpanded);
                const btn = c.querySelector('.btn-collapse');
                if (btn) btn.textContent = allExpanded ? '▾' : '▸';
              });
              toggleAllBtn.textContent = allExpanded ? 'Colapsar todo' : 'Expandir todo';
            });

            rightPanel.appendChild(wrap);
          });
        }

        scenarios.forEach(function (sc, idx) {
          drawerContainer.appendChild(createScenarioCard(sc, idx > 0));
        });

        const redocContainer = document.getElementById('redoc-container');
        const observer = new MutationObserver(function () {
          mountInlineSectionTesters();
        });
        observer.observe(redocContainer, { childList: true, subtree: true });

        if (window.Redoc) {
          window.Redoc.init(
            ${serializedSpec},
            ${serializedOptions},
            redocContainer,
            function () {
              mountInlineSectionTesters();
              setTimeout(mountInlineSectionTesters, 500);
            }
          );
        }
      });
    </script>
  </body>
</html>`;
}

/**
 * Configura la especificación OpenAPI (`/openapi.json`) y la interfaz visual Redoc (`/docs`)
 * manteniendo `helmet()` estricto en el resto de endpoints `/v1/*`.
 *
 * @param app - Instancia de la aplicación NestJS.
 */
export function setupOpenApiAndRedoc(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle(OPENAPI_METADATA.TITLE)
    .setDescription(OPENAPI_METADATA.DESCRIPTION)
    .setVersion(OPENAPI_METADATA.VERSION)
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: AUTH_HTTP.OPENAPI_BEARER_FORMAT },
      AUTH_HTTP.OPENAPI_SCHEME_NAME,
    )
    .addTag(OPENAPI_TAGS.PAYMENTS.NAME, OPENAPI_TAGS.PAYMENTS.DESCRIPTION)
    .addTag(OPENAPI_TAGS.SETTLEMENT.NAME, OPENAPI_TAGS.SETTLEMENT.DESCRIPTION)
    .addTag(OPENAPI_TAGS.OBSERVABILITY.NAME, OPENAPI_TAGS.OBSERVABILITY.DESCRIPTION)
    .build();

  const document = SwaggerModule.createDocument(app, config);
  const redocHtml = buildRedocHtml(document);
  const expressApp = app.getHttpAdapter().getInstance() as Express;

  expressApp.get(OPENAPI_ROUTES.SPEC_JSON, (_req: Request, res: Response) => {
    res.setHeader('Content-Type', REDOC_UI_CONFIG.CONTENT_TYPE_JSON);
    res.status(200).json(document);
  });

  expressApp.get(OPENAPI_ROUTES.DOCS, (_req: Request, res: Response) => {
    res.setHeader(REDOC_UI_CONFIG.CSP_HEADER, REDOC_UI_CONFIG.CSP_POLICY);
    res.setHeader(REDOC_UI_CONFIG.CORP_HEADER, REDOC_UI_CONFIG.CORP_CROSS_ORIGIN);
    res.setHeader('Content-Type', REDOC_UI_CONFIG.CONTENT_TYPE_HTML);
    res.status(200).send(redocHtml);
  });
}
