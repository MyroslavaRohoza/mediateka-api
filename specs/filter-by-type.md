# Filter by type

## Goal

A user wants to see only one kind of media at a time, such as only their books or only their games. Today the media list can be narrowed by status only. This feature lets a client ask for the items of a single type, while every client that does not ask keeps the list it gets now.

## Behavior: done when…

### Without the type filter

- A list request without `type` returns exactly what it returns now.

### Type filter

- `type` selects the items of one type: `book`, `movie`, `series` or `game`. Example: `GET /media?type=book`.
- The value ignores case: `type=Book` and `type=BOOK` work as `type=book`.
- The response format stays as it is now: `items`, `page`, `perPage`, `totalItems`, `totalPages`.

### With other list parameters

- `type` combines with the status filter: the list holds only the items that match both. Example: `type=game&status=completed` returns completed games.
- `type` combines with rating order and paging. The filters select the items, the order sorts them, and paging splits the sorted result into pages.
- `totalItems` and `totalPages` count only the items that match the filters.

### Invalid requests

Each of these answers 400, with a message that explains what is wrong and lists the allowed types (`book`, `movie`, `series`, `game`):

- A value that is not a type, such as `type=podcast` or `type=books`.
- An empty value: `type=`.
- A repeated parameter, such as `type=book&type=game`.

Also:

- An unknown query parameter is still ignored, as now. A misspelled name such as `typ=book` therefore returns the whole list.

### API description

- The `/docs` description covers `type`: the allowed values, case handling, how it combines with `status`, and the 400 answers above.

### Project documents

- After the feature is built, the Browsing line in `PRD.md` adds filtering by type, in one short phrase.

## Edge cases

- **No item of the requested type:** the answer is 200 with `items: []`, `totalItems: 0` and `totalPages: 0`, the same as a status filter with no match today.
- **No item matches both `type` and `status`:** the same empty answer.
- **A page past the last one:** the answer is the same as for the status filter today.

## Out of scope

- Several types in one request.
- Excluding a type, such as "everything but games".
- Filters on other fields: title, rating or completion date.
- Search by title.
- Item counts per type.
- Types beyond `book`, `movie`, `series`, `game`.
- Any change to the status filter, including its case handling.
- Any change to the response format, the default order or rating order.
- Any change to the list without `type`, including its paging.
- Rejecting unknown query parameters. If it is wanted, it is a separate roadmap task for every list parameter.

## Open questions

None. If a new one comes up, add it here and ask the user before you pick an answer.
