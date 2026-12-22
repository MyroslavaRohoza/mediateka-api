import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Router } from "express";
import createError from "http-errors";
import { parse } from "yaml";
import { logger } from "../logger.ts";

export const OPENAPI_FILE = fileURLToPath(
  new URL("../../docs/openapi.yaml", import.meta.url),
);

// Swagger UI's own files, served by this server so that the page works
// without internet access.
const SWAGGER_UI_DIR = dirname(
  createRequire(import.meta.url).resolve("swagger-ui-dist/package.json"),
);
const SWAGGER_UI_ASSETS = [
  "swagger-ui.css",
  "swagger-ui-bundle.js",
  "favicon-16x16.png",
  "favicon-32x32.png",
];

const PAGE = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Mediateka API</title>
    <link rel="stylesheet" href="/docs/swagger-ui.css" />
    <link rel="icon" type="image/png" href="/docs/favicon-32x32.png" sizes="32x32" />
    <link rel="icon" type="image/png" href="/docs/favicon-16x16.png" sizes="16x16" />
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="/docs/swagger-ui-bundle.js"></script>
    <script>
      window.ui = SwaggerUIBundle({
        url: "/docs/openapi.yaml",
        dom_id: "#swagger-ui",
        deepLinking: true,
        // Swagger UI otherwise sends the description's URL to
        // validator.swagger.io on any host but localhost.
        validatorUrl: null,
      });
    </script>
  </body>
</html>
`;

export type OpenApiFile =
  { available: true; text: string } | { available: false; reason: string };

// Reads the description once, at startup. A missing or invalid file leaves
// the API running and makes only the documentation unavailable.
export function loadOpenApiFile(path: string): OpenApiFile {
  try {
    const text = readFileSync(path, "utf8");
    const parsed: unknown = parse(text);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("openapi" in parsed)
    ) {
      return { available: false, reason: "it has no `openapi` field" };
    }
    return { available: true, text };
  } catch (error) {
    return {
      available: false,
      reason: error instanceof Error ? error.message : String(error),
    };
  }
}

export function createDocsRouter(path: string): Router {
  const router = Router();
  const file = loadOpenApiFile(path);

  if (!file.available) {
    logger.error(
      `API documentation is unavailable: cannot load ${path}: ${file.reason}`,
    );
    router.use(() => {
      // expose: http-errors hides the message of a 5xx error by default.
      throw createError(503, "API documentation is unavailable", {
        expose: true,
      });
    });
    return router;
  }

  router.get("/", (_req, res) => {
    res.type("html").send(PAGE);
  });
  router.get("/openapi.yaml", (_req, res) => {
    res.type("application/yaml").send(file.text);
  });
  for (const asset of SWAGGER_UI_ASSETS) {
    router.get(`/${asset}`, (_req, res) => {
      res.sendFile(join(SWAGGER_UI_DIR, asset));
    });
  }
  return router;
}

export const docsRouter = createDocsRouter(OPENAPI_FILE);
