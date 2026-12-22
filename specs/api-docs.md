# API documentation

## Goal

Mediateka has no frontend, so clients work with the REST API directly. This feature gives them one page that describes the whole API and lets them try it, starting with how to register or log in. The description stays true as the code changes.

## Behavior: done when…

### Page and file

- `/docs` shows a Swagger UI page with the API description.
- `/docs/openapi.yaml` returns the description file itself, `docs/openapi.yaml` in the repository, so that clients can import it into other tools.
- Both addresses open without login in every environment, production included.
- The page works without internet access: the server itself serves everything the page needs.

### Requests from the page

- A visitor can execute any described request from the page, including create, update and delete. The requests are real and change real data.
- After a visitor logs in or registers from the page, the next requests from it run as that user.
- The login request is prefilled with the demo user, `demo@example.com` / `password123`. A note beside it says that:
  - this user exists only after the demo data is loaded with `npm run db:reset`;
  - that command deletes all existing data.
- The registration example uses a different email from the demo user's.

### Description

- All 9 existing routes are described: 4 for the account and 5 for the media list. Each has examples and its possible errors.
- The description states the rules that the fields alone do not show:
  - only completed items have a rating;
  - the server sets the completion date;
  - another user's item answers 404;
  - an unknown query parameter is ignored, so `/media?type=book` returns the unfiltered list, while an unknown body field answers 400.
- Where `PRD.md` has an open question, the description states the current behavior as plain fact, without a mark that it may change.
- The text is in English.

### Drift check

- `npm test` fails when the description and the code differ in routes, request fields or request parameters, and the failure names what differs.
- The check also covers the limits on each field and parameter: required or optional, allowed values, minimum and maximum, and defaults.

### Project documents

- `README.md` has a short section that links to `/docs`.
- `README.md` has one sentence beside the demo user's credentials that warns against loading the demo data on a public server.
- `PRD.md` lists the documentation page among the features.
- The Docs section of `CLAUDE.md` has a line with the path `docs/openapi.yaml` in backticks, saying that the file must be updated together with the code whenever any endpoint changes.

## Edge cases

- **`docs/openapi.yaml` is missing or invalid:** the server starts and the API works as usual, every address under `/docs` answers 503 with `{ "message": "API documentation is unavailable" }`, and the server logs the problem at startup.
- **Demo data not loaded:** the prefilled login answers 401.
- **Not logged in:** media requests from the page answer 401, the same as from any other client.
- **Demo email used to register while the demo data is loaded:** the answer is 409.
- **Root address `/`:** it still answers 404, with no redirect to `/docs`.
- **The documentation's own addresses:** `/docs` and `/docs/openapi.yaml` are absent from the description, and the drift check accepts that.
- **Rules that depend on several fields, explanations, examples or response formats differ from the code:** the drift check does not cover these; the author keeps them correct.
- **A bug in the API found while describing it:** report it to the user and leave the code as it is.

## Out of scope

- Any change to existing API behavior: routes, rules, status codes or error messages.
- Answers to the open questions in `PRD.md`.
- Sorting by rating and filtering by type. Each is a separate roadmap task that updates the description with its own code.
- API versions, such as `/v1`, and a changelog.
- Custom page design and translations.
- Generated clients and a ready-made Postman collection.

## Open questions

None. If a new one comes up, add it here and ask the user before you pick an answer.
