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

The user confirmed these rules:

1. Each user sees and changes only their own items. Another user's items stay invisible.
2. A rating is an integer from 1 to 5.
3. Only completed items have a rating.

These rules come from the current code. The user has not confirmed them:

4. A new item gets the status `planned` unless the client sets another.
5. When an item becomes completed, its completion date is set to the current time. The date does not change while the item stays completed.
6. When an item leaves completed, its rating and completion date are cleared.
7. A title is 1–100 characters, with surrounding whitespace trimmed.
8. Emails are case-insensitive and unique. Passwords are at least 8 characters long.
9. A session lasts 7 days.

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
