# Mediateka: Product Requirements

## Product

Mediateka is a backend API for one person's media list: the books, movies, series and games they plan to start, are in the middle of, or have finished. Each user is one person with a private list. There is no frontend; clients talk to the REST API.

## Features

- **Account:** register with email and password, log in, log out, and get the current user. Sessions are cookie-based.
- **Media list:** create, read, update and delete items in your own list.
  - Each item has a title, a type (book, movie, series or game) and a status (planned, in_progress or completed). Completed items also have a rating and a completion date.
- **Browsing:** list your items newest first or sort them by rating with unrated items last, filter by status and by type, and page through the results.
- **API documentation:** a page at `/docs`, open without login, describes every endpoint and lets you send requests from it. The description file is served at `/docs/openapi.yaml`.

The product has no other features.

## Business rules

Each rule names the code that implements it.

The user confirmed these rules:

1. Each user sees and changes only their own items. Another user's items stay invisible: they answer 404, the same as a missing item.
   - Source: every query filters by `userId` in `src/media/media.service.ts:68` (list), `:90` (get), `:126` (update), `:143` (delete); 404 in `src/media/media.service.ts:93-95`, `:135`, `:145-147`. All media routes require login: `src/media/media.router.ts:14`.
2. A rating is an integer from 1 to 5.
   - Source: `ratingSchema` in `src/media/media.schema.ts:9`, used in `src/media/media.schema.ts:15` (create) and `:23` (update).
3. Only completed items have a rating.
   - Source: `src/media/completion-rule.ts:22-33` rejects a rating for an item that is not completed and clears it.

These rules come from the current code. The user has not confirmed them:

4. A new item gets the status `planned` unless the client sets another.
   - Source: `src/media/media.schema.ts:14`, `src/media/completion-rule.ts:20`, `prisma/schema.prisma:46`.
5. When an item becomes completed, its completion date is set to the current time. The date does not change while the item stays completed.
   - Source: `src/media/completion-rule.ts:43` (set to now), `src/media/completion-rule.ts:35-41` (kept while completed). Applied on create and update: `src/media/media.service.ts:104`, `:123`.
6. When an item leaves completed, its rating and completion date are cleared.
   - Source: `src/media/completion-rule.ts:32`.
7. A title is 1–100 characters, with surrounding whitespace trimmed.
   - Source: `src/media/media.schema.ts:7`.
8. An item's type is book, movie, series or game; its status is planned, in_progress or completed.
   - Source: `prisma/schema.prisma:11-22`, `src/media/media.schema.ts:4-5`.
9. Emails are case-insensitive and unique. Passwords are at least 8 characters long.
   - Source: lowercase in `src/auth/auth.schema.ts:3`, unique in `prisma/schema.prisma:26`, 409 on a taken email in `src/auth/auth.service.ts:48-53`, password length in `src/auth/auth.schema.ts:7`.
10. A session lasts 7 days.
    - Source: `SESSION_TTL_MS` in `src/auth/auth.service.ts:9`, used for the session in `src/auth/auth.service.ts:32` and the cookie in `src/middleware/authenticate.ts:27`; expired sessions are refused in `src/auth/auth.service.ts:91`.

### Browsing rules

The user decided these rules in the feature specs.

11. Without `sort`, the list is newest first.
    - Source: `NEWEST_FIRST` in `src/media/media.service.ts:40-43`, `src/media/media.service.ts:53`. Spec: `specs/sort-by-rating.md`.
12. `sort=rating` orders by rating, `desc` by default or `asc` with `order`. Unrated items come last in both directions. Equal ratings come newest first. `order` works only with `sort=rating`.
    - Source: `src/media/media.service.ts:45-54`, `src/media/media.schema.ts:51-56`, `:75-92`. Spec: `specs/sort-by-rating.md`.
13. `type` filters the list by one type per request, in any case. An unknown or repeated type answers 400.
    - Source: `src/media/media.schema.ts:57-63`, `:68-72`. Spec: `specs/filter-by-type.md`.
14. The `status` and `type` filters combine: items must match both. Sorting and pages apply to the filtered items, and `totalItems` and `totalPages` count only them.
    - Source: `src/media/media.service.ts:68-85`. Spec: `specs/filter-by-type.md`.
15. A page holds 1–100 items, 20 by default; pages start at 1.
    - Source: `src/media/media.schema.ts:73-74`.

### Documentation rules

16. The documentation page at `/docs` and the description at `/docs/openapi.yaml` open without login. If the description file is missing or invalid, the API keeps working and `/docs` answers 503.
    - Source: `src/app.ts:32` (no `authenticate`), `src/docs/docs.router.ts:78-107`. Spec: `specs/api-docs.md`.

## Open questions

The user has not answered these questions. Until they do, keep the current behavior, shown in brackets.

- Is a rating required for completed items? (Currently optional.)
- Should leaving completed erase the rating and completion date, or keep them? (Currently erased.)
- May users set or edit the completion date? (Currently server-only.)
- May users remove the rating of a completed item? (Currently impossible.)
- Are any status transitions forbidden, for example planned → completed directly? (Currently all are allowed.)
- Are duplicate items allowed, and what counts as a duplicate: the title, or the title and type together? Does case matter? (Currently duplicates are allowed.)
- Is 100 characters the right title limit? What password policy is required? Is a 7-day session right?
- Should another user's item answer 404 or 403? (Currently 404.)
