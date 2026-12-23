# mediateka-api

REST API for a personal list of books, movies, series and games. Express 5, Prisma 7 on SQLite, Zod 4. TypeScript runs directly on Node with no build step.

## Docs

- `PRD.md`: the product, its features, business rules and open questions. Read it before you change behavior, add an endpoint or field, or touch rating, status or completion logic. When a task depends on an open question, ask the user before you pick an answer.
- `ROADMAP.md`: planned tasks in priority order. Read it when you pick the next task or plan new work.
- `docs/openapi.yaml`: the API description behind the `/docs` page. Update it together with the code whenever any endpoint changes: edit `src/docs/openapi.metadata.ts` or the Zod schemas, then run `npm run docs:generate`. `npm test` fails while the file is out of date.
- `specs/`: one specification per feature: behavior, edge cases, scope and open questions. Read the feature's file before you plan, build, change or review that feature.

## Checks

Run these after every change. All three pass on the current code.

- `npm run typecheck`
- `npm run lint`
- `npm run format:check`

## Reuse before you write

Each feature folder (`src/auth/`, `src/media/`) holds a router, controller, service and Zod schema. New code follows the same split. Extend the existing pieces:

- **Validation:** `validate({ body, query, params })` from `src/middleware/validate.ts`.
  - The parsed body replaces `req.body`.
  - The parsed query and params go to `res.locals.query` and `res.locals.params`. Read them from there; `req.query` and `req.params` still hold the raw strings.
- **Schemas:** `src/media/media.schema.ts`.
  - `mediaTypeSchema` and `mediaStatusSchema` are built from the Prisma enums.
  - `ratingSchema` (integer 1–5).
  - Create and update bodies: `createMediaSchema` and `updateMediaSchema`.
  - List query: `listMediaQuerySchema` (`page`, `perPage` 1–100).
  - Id param: `mediaIdParamsSchema`.
  - Auth: `registerSchema` and `loginSchema` in `src/auth/auth.schema.ts`.
  - Request bodies use `z.strictObject`. Each schema exports a `z.infer` type next to it.
- **Auth:** `authenticate` and `getAuthUser(res)` from `src/middleware/authenticate.ts`. The session cookie goes through `readSessionToken`, `setSessionCookie` and `clearSessionCookie`, all in that file.
- **Token hashing:** `hashToken` in `src/helpers/hash-token.ts`.
- **Completion state:** `applyCompletionRule` in `src/media/completion-rule.ts`. It is the single source of truth for `status`, `rating` and `completedAt`.
- **Errors:**
  - Throw `http-errors` (`createError(404, ...)`) or a `ZodError`. `src/middleware/error-handler.ts` turns them into `{ message, errors }`.
  - Prisma `P2002` becomes 409 (`src/auth/auth.service.ts:50`). Prisma `P2025` becomes 404 (`src/media/media.service.ts:135`).
- **Env:** use `env` from `src/config/env.ts`; it is Zod-validated. Add a new variable to its schema and to `.env.example`.

## Traps

- **Media writes:** every write that sets `status` or `rating` goes through `applyCompletionRule` (as `create` and `update` do in `src/media/media.service.ts:104,123`).
  - The database enforces none of the rules. It has no CHECK on the rating range, the enum values, or rating being completed-only.
  - `completedAt` is set by the server only.
- **Ownership:** every media query filters by `userId` from `getAuthUser(res)`. Another user's item answers 404, the same as a missing item (`src/media/media.service.ts:64-148`).
- **Imports** carry the `.ts` extension. Only erasable TypeScript syntax is allowed (`erasableSyntaxOnly` in `tsconfig.json`). Use union types instead of `enum`, and plain fields instead of parameter properties.
- **Prisma client:**
  - It is generated into `generated/prisma/`, which is git-ignored and lint-ignored.
  - Import enums from `generated/prisma/enums.ts`.
  - After you edit `prisma/schema.prisma`, the client and a migration must be regenerated. That writes files and changes the database, so ask the user first.
- **`listMediaQuerySchema`** is a plain `z.object`, so unknown query parameters are dropped silently. Bodies are strict and reject unknown keys.
- **The session cookie** is `secure` only when `NODE_ENV=production`. `.env.example` does not set `NODE_ENV`.
