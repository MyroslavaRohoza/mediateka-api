import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";

export type Schemas = {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
};

type Middleware = (req: Request, res: Response, next: NextFunction) => void;

// The schemas of each middleware that validate() returned, read by the
// OpenAPI generator so that the docs describe what the route accepts.
const schemasByMiddleware = new WeakMap<Middleware, Schemas>();

export function validate(schemas: Schemas): Middleware {
  const middleware: Middleware = (req, res, next) => {
    if (schemas.body) {
      req.body = schemas.body.parse(req.body);
    }
    if (schemas.query) {
      res.locals["query"] = schemas.query.parse(req.query);
    }
    if (schemas.params) {
      res.locals["params"] = schemas.params.parse(req.params);
    }
    next();
  };
  schemasByMiddleware.set(middleware, schemas);
  return middleware;
}

export function getValidationSchemas(handler: unknown): Schemas | undefined {
  return typeof handler === "function"
    ? schemasByMiddleware.get(handler as Middleware)
    : undefined;
}
