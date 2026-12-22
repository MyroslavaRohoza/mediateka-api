import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "../app.ts";
import { errorHandler } from "../middleware/error-handler.ts";
import {
  OPENAPI_FILE,
  createDocsRouter,
  loadOpenApiFile,
} from "./docs.router.ts";
import { listRoutes, renderOpenApiYaml, routeKey } from "./openapi.ts";
import { routeDocs } from "./openapi.metadata.ts";

describe("docs/openapi.yaml", () => {
  it("matches the routes and schemas in the code", () => {
    const committed = readFileSync(OPENAPI_FILE, "utf8").replace(/\r\n/g, "\n");

    expect(
      renderOpenApiYaml(app),
      "docs/openapi.yaml is out of date: run `npm run docs:generate`",
    ).toBe(committed);
  });

  it("documents every route of the API and nothing else", () => {
    const routes = listRoutes(app).map(routeKey).sort();

    expect(routes).toEqual(Object.keys(routeDocs).sort());
    expect(routes.some((key) => key.includes("/docs"))).toBe(false);
  });
});

describe("GET /docs", () => {
  it("serves the Swagger UI page from this server only", async () => {
    const res = await request(app).get("/docs");

    expect(res.status).toBe(200);
    expect(res.type).toBe("text/html");
    expect(res.text).toContain("/docs/openapi.yaml");
    expect(res.text).not.toMatch(/https?:\/\//);
    // The bundled Swagger UI defaults to an online validator.
    expect(res.text).toContain("validatorUrl: null");
  });

  it("serves the Swagger UI files", async () => {
    const css = await request(app).get("/docs/swagger-ui.css");
    const js = await request(app).get("/docs/swagger-ui-bundle.js");

    expect(css.status).toBe(200);
    expect(js.status).toBe(200);
  });

  it("serves the description file without a session", async () => {
    const res = await request(app).get("/docs/openapi.yaml");

    expect(res.status).toBe(200);
    expect(res.type).toBe("application/yaml");
    expect(res.text).toContain("openapi: 3.1.0");
  });

  it("leaves the root address unanswered", async () => {
    const res = await request(app).get("/");

    expect(res.status).toBe(404);
  });
});

describe("a missing or invalid description file", () => {
  const missing = join(tmpdir(), "mediateka-missing-openapi.yaml");
  const invalid = join(tmpdir(), "mediateka-invalid-openapi.yaml");

  it("is reported as unavailable instead of throwing", () => {
    writeFileSync(invalid, "title: [unclosed\n");

    expect(loadOpenApiFile(missing)).toMatchObject({ available: false });
    expect(loadOpenApiFile(invalid)).toMatchObject({ available: false });
  });

  it("makes only the documentation answer 503", async () => {
    const docsApp = express();
    docsApp.use("/docs", createDocsRouter(missing));
    docsApp.use(errorHandler);

    const page = await request(docsApp).get("/docs");
    const file = await request(docsApp).get("/docs/openapi.yaml");

    expect(page.status).toBe(503);
    expect(file.status).toBe(503);
    expect(page.body).toEqual({ message: "API documentation is unavailable" });
  });
});
