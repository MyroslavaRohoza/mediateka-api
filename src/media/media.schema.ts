import { z } from "zod";
import { MediaStatus, MediaType } from "../../generated/prisma/enums.ts";

export const mediaTypeSchema = z.enum(MediaType);
export const mediaStatusSchema = z.enum(MediaStatus);

const titleSchema = z.string().trim().min(1).max(100);

export const ratingSchema = z.number().int().min(1).max(5);

export const createMediaSchema = z.strictObject({
  title: titleSchema,
  type: mediaTypeSchema,
  status: mediaStatusSchema.default("planned"),
  rating: ratingSchema.optional(),
});

export const updateMediaSchema = z
  .strictObject({
    title: titleSchema.optional(),
    type: mediaTypeSchema.optional(),
    status: mediaStatusSchema.optional(),
    rating: ratingSchema.optional(),
  })
  .refine((changes) => Object.keys(changes).length > 0, {
    error: "At least one field is required",
    // Skip when the body already has other errors, such as unknown fields.
    when: (payload) => payload.issues.length === 0,
  });

// Matches the values in any case. A preprocess, unlike a pipe, keeps the
// enum values in the OpenAPI description.
function caseInsensitive<T extends z.ZodType>(schema: T) {
  return z.preprocess(
    (value) => (typeof value === "string" ? value.toLowerCase() : value),
    schema,
  );
}

// A repeated query parameter arrives as an array. Other issues keep Zod's
// own message.
function repeatedParamError(message = "Give this parameter only once") {
  return (issue: { input?: unknown }) =>
    Array.isArray(issue.input) ? message : undefined;
}

const mediaTypeValues = Object.values(MediaType);
// "book, movie, series or game"
const mediaTypeList = `${mediaTypeValues.slice(0, -1).join(", ")} or ${mediaTypeValues.at(-1)}`;

export const mediaSortSchema = caseInsensitive(
  z.enum(["rating"], { error: repeatedParamError() }),
);
export const mediaOrderSchema = caseInsensitive(
  z.enum(["asc", "desc"], { error: repeatedParamError() }),
);
export const mediaTypeFilterSchema = caseInsensitive(
  z.enum(MediaType, {
    error: repeatedParamError(
      `Give this parameter only once: ${mediaTypeList}`,
    ),
  }),
);

export const listMediaQuerySchema = z
  .object({
    status: mediaStatusSchema.optional(),
    type: mediaTypeFilterSchema
      .optional()
      .describe(
        `Only items of this type: ${mediaTypeList}. One type per request; any case is accepted. Combines with \`status\`: items must match both.`,
      ),
    page: z.coerce.number().int().min(1).default(1),
    perPage: z.coerce.number().int().min(1).max(100).default(20),
    sort: mediaSortSchema
      .optional()
      .describe(
        "`rating` sorts by rating; unrated items come last. Any case is accepted.",
      ),
    order: mediaOrderSchema
      .optional()
      .describe(
        "Direction of `sort=rating`: `desc` (5 → 1, the default) or `asc`. Any case is accepted. Only with `sort=rating`.",
      ),
  })
  .refine((query) => query.order === undefined || query.sort !== undefined, {
    // The error handler prefixes the field: "order: Works only with ...".
    error: "Works only with sort=rating",
    path: ["order"],
    // Skip when the query already has other errors.
    when: (payload) => payload.issues.length === 0,
  });

export const mediaIdParamsSchema = z.object({
  id: z.coerce.number().int().min(1).max(2147483647),
});

export type MediaStatusValue = z.infer<typeof mediaStatusSchema>;
export type MediaTypeValue = z.infer<typeof mediaTypeSchema>;
export type MediaSortValue = z.infer<typeof mediaSortSchema>;
export type MediaOrderValue = z.infer<typeof mediaOrderSchema>;
export type CreateMediaInput = z.infer<typeof createMediaSchema>;
export type UpdateMediaInput = z.infer<typeof updateMediaSchema>;
export type ListMediaQuery = z.infer<typeof listMediaQuerySchema>;
export type MediaIdParams = z.infer<typeof mediaIdParamsSchema>;
