import type { Express } from "express";
import { stringify } from "yaml";
import { z } from "zod";
import { authenticate } from "../middleware/authenticate.ts";
import { getValidationSchemas } from "../middleware/validate.ts";
import { errorSchema, routeDocs } from "./openapi.metadata.ts";
import type { ResponseDoc } from "./openapi.metadata.ts";

// The documentation's own routes are not part of the API description.
const DOCS_PREFIX = "/docs";

const SECURITY_SCHEME = "sessionCookie";

type JsonSchema = Record<string, unknown>;

type RouteInfo = {
  method: string;
  path: string;
  handlers: unknown[];
  authenticated: boolean;
};

// The parts of an Express 5 router layer that the generator reads.
type Layer = {
  handle?: unknown;
  rawPath?: unknown;
  route?: {
    path?: unknown;
    methods?: Record<string, boolean>;
    stack?: Layer[];
  };
};

function layersOf(handle: unknown): Layer[] | undefined {
  if (typeof handle === "function" && "stack" in handle) {
    const stack: unknown = handle.stack;
    return Array.isArray(stack) ? (stack as Layer[]) : undefined;
  }
  return undefined;
}

function collectRoutes(
  layers: Layer[],
  prefix: string,
  authenticatedByParent: boolean,
): RouteInfo[] {
  const routes: RouteInfo[] = [];
  let authenticated = authenticatedByParent;
  for (const layer of layers) {
    const { route } = layer;
    if (route !== undefined && typeof route.path === "string") {
      const handlers = (route.stack ?? []).map((inner) => inner.handle);
      const path = route.path === "/" ? prefix : prefix + route.path;
      for (const method of Object.keys(route.methods ?? {})) {
        routes.push({
          method: method.toUpperCase(),
          path: path === "" ? "/" : path,
          handlers,
          authenticated: authenticated || handlers.includes(authenticate),
        });
      }
      continue;
    }
    if (layer.handle === authenticate) {
      authenticated = true;
      continue;
    }
    const nested = layersOf(layer.handle);
    if (nested !== undefined && typeof layer.rawPath === "string") {
      const mountPath = prefix + layer.rawPath;
      if (mountPath !== DOCS_PREFIX) {
        routes.push(...collectRoutes(nested, mountPath, authenticated));
      }
    }
  }
  return routes;
}

export function listRoutes(app: Express): RouteInfo[] {
  return collectRoutes(layersOf(app.router) ?? [], "", false);
}

export function routeKey(route: { method: string; path: string }): string {
  return `${route.method} ${route.path}`;
}

function toJsonSchema(schema: z.ZodType, io: "input" | "output"): JsonSchema {
  const json: JsonSchema = z.toJSONSchema(schema, {
    io,
    unrepresentable: "any",
  });
  delete json["$schema"];
  return json;
}

function toOpenApiPath(path: string): string {
  return path.replace(/:(\w+)/g, "{$1}");
}

function parametersFrom(
  schema: z.ZodType | undefined,
  location: "path" | "query",
): JsonSchema[] {
  if (schema === undefined) {
    return [];
  }
  const json = toJsonSchema(schema, "input");
  const properties = (json["properties"] ?? {}) as Record<string, JsonSchema>;
  const required = (json["required"] ?? []) as string[];
  return Object.entries(properties).map(([name, propertySchema]) => ({
    name,
    in: location,
    required: location === "path" || required.includes(name),
    schema: propertySchema,
  }));
}

function responseObject(doc: ResponseDoc): JsonSchema {
  if (doc.schema === undefined) {
    return { description: doc.description };
  }
  const media: JsonSchema = { schema: toJsonSchema(doc.schema, "output") };
  if (doc.example !== undefined) {
    media["example"] = doc.example;
  }
  return {
    description: doc.description,
    content: { "application/json": media },
  };
}

const validationError: ResponseDoc = {
  description:
    "The request is invalid. `message` describes the first problem; `errors` lists all of them by field.",
  schema: errorSchema,
  example: {
    message: "title: Too small: expected string to have >=1 characters",
    errors: {
      title: ["Too small: expected string to have >=1 characters"],
    },
  },
};

const unauthorized: ResponseDoc = {
  description: "No valid session: log in first.",
  schema: errorSchema,
  example: { message: "Unauthorized" },
};

function operationFor(route: RouteInfo): JsonSchema {
  const doc = routeDocs[routeKey(route)];
  if (doc === undefined) {
    throw new Error(`No OpenAPI metadata for ${routeKey(route)}`);
  }
  const schemas = route.handlers
    .map((handler) => getValidationSchemas(handler))
    .find((found) => found !== undefined);

  const responses: Record<number, ResponseDoc> = { ...doc.responses };
  if (schemas !== undefined) {
    responses[400] = validationError;
  }
  if (route.authenticated) {
    responses[401] ??= unauthorized;
  }

  const operation: JsonSchema = {
    tags: [doc.tag],
    summary: doc.summary,
  };
  if (doc.description !== undefined) {
    operation["description"] = doc.description;
  }
  const parameters = [
    ...parametersFrom(schemas?.params, "path"),
    ...parametersFrom(schemas?.query, "query"),
  ];
  if (parameters.length > 0) {
    operation["parameters"] = parameters;
  }
  if (schemas?.body !== undefined) {
    const media: JsonSchema = { schema: toJsonSchema(schemas.body, "input") };
    if (doc.requestExample !== undefined) {
      media["example"] = doc.requestExample;
    }
    operation["requestBody"] = {
      required: true,
      content: { "application/json": media },
    };
  }
  operation["responses"] = Object.fromEntries(
    Object.entries(responses)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([status, response]) => [status, responseObject(response)]),
  );
  operation["security"] = route.authenticated
    ? [{ [SECURITY_SCHEME]: [] }]
    : [];
  return operation;
}

export function buildOpenApiDocument(app: Express): JsonSchema {
  const routes = listRoutes(app);
  const routeKeys = new Set(routes.map(routeKey));
  const undocumented = [...routeKeys].filter((key) => !(key in routeDocs));
  const missing = Object.keys(routeDocs).filter((key) => !routeKeys.has(key));
  if (undocumented.length > 0 || missing.length > 0) {
    throw new Error(
      [
        "The routes and src/docs/openapi.metadata.ts differ.",
        ...undocumented.map((key) => `  No metadata for the route ${key}`),
        ...missing.map(
          (key) => `  Metadata for a route that does not exist: ${key}`,
        ),
      ].join("\n"),
    );
  }

  const paths: Record<string, Record<string, JsonSchema>> = {};
  for (const route of routes) {
    const path = toOpenApiPath(route.path);
    paths[path] = {
      ...paths[path],
      [route.method.toLowerCase()]: operationFor(route),
    };
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "Mediateka API",
      version: "1.0.0",
      description: [
        "A personal list of books, movies, series and games. Each user sees and changes only their own items.",
        "",
        "Log in with `POST /auth/login`: the response sets the `session` cookie, and the browser sends it with the next requests. Requests from this page are real and change real data.",
        "",
        "Every error answers `{ message, errors? }`.",
      ].join("\n"),
    },
    tags: [
      { name: "Account", description: "Register, log in and log out." },
      { name: "Media", description: "Your list of media items." },
    ],
    paths,
    components: {
      securitySchemes: {
        [SECURITY_SCHEME]: {
          type: "apiKey",
          in: "cookie",
          name: "session",
          description:
            "Set by `POST /auth/register` and `POST /auth/login`; the browser sends it on its own.",
        },
      },
    },
  };
}

export function renderOpenApiYaml(app: Express): string {
  const header =
    "# Generated by `npm run docs:generate` from the routes and Zod schemas.\n" +
    "# Edit src/docs/openapi.metadata.ts or the schemas, not this file.\n";
  return header + stringify(buildOpenApiDocument(app), { lineWidth: 0 });
}
