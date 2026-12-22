import { z } from "zod";
import {
  mediaStatusSchema,
  mediaTypeSchema,
  ratingSchema,
} from "../media/media.schema.ts";

// What the OpenAPI document says about each route beyond its request schemas,
// which come from the route's validate() middleware. The generator adds the
// 400 and 401 responses itself, from the route's validation and
// authentication.

export type ResponseDoc = {
  description: string;
  schema?: z.ZodType;
  example?: unknown;
};

export type RouteDoc = {
  tag: "Account" | "Media";
  summary: string;
  description?: string;
  requestExample?: unknown;
  responses: Record<number, ResponseDoc>;
};

const userSchema = z.object({
  id: z.int(),
  email: z.string(),
});

const mediaItemSchema = z.object({
  id: z.int(),
  title: z.string(),
  type: mediaTypeSchema,
  status: mediaStatusSchema,
  rating: ratingSchema.nullable(),
  completedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

const mediaPageSchema = z.object({
  items: z.array(mediaItemSchema),
  page: z.int(),
  perPage: z.int(),
  totalItems: z.int(),
  totalPages: z.int(),
});

export const errorSchema = z.object({
  message: z.string(),
  errors: z
    .record(z.string(), z.array(z.string()))
    .optional()
    .describe(
      "Validation errors by field. `body` holds errors about the body as a whole.",
    ),
});

const exampleUser = { id: 1, email: "demo@example.com" };

const exampleItem = {
  id: 42,
  title: "Dune",
  type: "book",
  status: "completed",
  rating: 5,
  completedAt: "2026-12-20T18:30:00.000Z",
  createdAt: "2026-12-01T09:00:00.000Z",
  updatedAt: "2026-12-20T18:30:00.000Z",
};

const mediaNotFound: ResponseDoc = {
  description:
    "No item with this id in your list. Another user's item answers the same way.",
  schema: errorSchema,
  example: { message: "Media item not found" },
};

const COMPLETION_RULES = [
  "Only completed items have a rating; a rating for any other status answers 400.",
  "The server sets `completedAt` when an item becomes completed and keeps it while the item stays completed.",
  "When an item leaves completed, its rating and `completedAt` are cleared.",
].join(" ");

export const routeDocs: Record<string, RouteDoc> = {
  "POST /auth/register": {
    tag: "Account",
    summary: "Register",
    description:
      "Creates an account and logs it in: the response sets the `session` cookie. Emails are case-insensitive.",
    requestExample: { email: "new.user@example.com", password: "password123" },
    responses: {
      201: {
        description: "The account is created and logged in.",
        schema: userSchema,
        example: { id: 2, email: "new.user@example.com" },
      },
      409: {
        description: "The email is already taken.",
        schema: errorSchema,
        example: { message: "Email is already taken" },
      },
    },
  },
  "POST /auth/login": {
    tag: "Account",
    summary: "Log in",
    description: [
      "Sets the `session` cookie for 7 days. After a login from this page, the next requests from it run as this user.",
      "",
      "The example is the demo user. It exists only after the demo data is loaded with `npm run db:reset`, and that command deletes all existing data.",
    ].join("\n"),
    requestExample: { email: "demo@example.com", password: "password123" },
    responses: {
      200: {
        description: "Logged in.",
        schema: userSchema,
        example: exampleUser,
      },
      401: {
        description: "Wrong email or password.",
        schema: errorSchema,
        example: { message: "Invalid email or password" },
      },
    },
  },
  "POST /auth/logout": {
    tag: "Account",
    summary: "Log out",
    description:
      "Ends the current session and clears the `session` cookie. Answers 204 also without a session.",
    responses: {
      204: { description: "Logged out." },
    },
  },
  "GET /auth/me": {
    tag: "Account",
    summary: "Get the current user",
    responses: {
      200: {
        description: "The logged-in user.",
        schema: userSchema,
        example: exampleUser,
      },
    },
  },
  "GET /media": {
    tag: "Media",
    summary: "List your items",
    description: [
      "Lists your items, newest first.",
      "",
      "`type` keeps only the items of one type: `book`, `movie`, `series` or `game`, in any case. With `status` too, items must match both.",
      "",
      "`sort=rating` sorts them by rating: `order=desc` (the default) puts 5 first, `order=asc` puts 1 first. Unrated items always come last, and items with the same rating come newest first. `sort` and `order` accept any case. The `status` and `type` filters apply before sorting, pages split the sorted list, and the totals count only the matching items.",
      "",
      "Answers 400: a `type` other than the four types, a `sort` other than `rating`, an `order` other than `asc` or `desc`, an empty value, a repeated parameter, or `order` without `sort=rating`. A bad `type` answer lists the allowed types.",
      "",
      "Unknown query parameters are ignored: `/media?colour=red` returns the unfiltered list.",
    ].join("\n"),
    responses: {
      200: {
        description: "One page of your items.",
        schema: mediaPageSchema,
        example: {
          items: [exampleItem],
          page: 1,
          perPage: 20,
          totalItems: 1,
          totalPages: 1,
        },
      },
    },
  },
  "POST /media": {
    tag: "Media",
    summary: "Create an item",
    description: `The status defaults to \`planned\`. The title is trimmed. Unknown fields answer 400. ${COMPLETION_RULES}`,
    requestExample: {
      title: "Dune",
      type: "book",
      status: "completed",
      rating: 5,
    },
    responses: {
      201: {
        description: "The created item.",
        schema: mediaItemSchema,
        example: exampleItem,
      },
    },
  },
  "GET /media/:id": {
    tag: "Media",
    summary: "Get an item",
    responses: {
      200: {
        description: "The item.",
        schema: mediaItemSchema,
        example: exampleItem,
      },
      404: mediaNotFound,
    },
  },
  "PATCH /media/:id": {
    tag: "Media",
    summary: "Update an item",
    description: `Changes only the fields you send; send at least one. Unknown fields answer 400. ${COMPLETION_RULES}`,
    requestExample: { status: "completed", rating: 4 },
    responses: {
      200: {
        description: "The updated item.",
        schema: mediaItemSchema,
        example: exampleItem,
      },
      404: mediaNotFound,
    },
  },
  "DELETE /media/:id": {
    tag: "Media",
    summary: "Delete an item",
    responses: {
      204: { description: "The item is deleted." },
      404: mediaNotFound,
    },
  },
};
