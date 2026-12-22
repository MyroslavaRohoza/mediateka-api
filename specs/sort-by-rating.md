# Sort by rating

## Goal

A user wants to see their best-rated or worst-rated items first. Today the media list always comes newest first. This feature lets a client ask for the list in rating order, while every client that does not ask keeps the order it gets now.

## Behavior: done when…

### Default order

- A list request that does not ask for rating order returns items newest first, exactly as now.

### Rating order

- `sort=rating` asks for rating order. `order=desc` returns highest first (5 → 1); `order=asc` returns lowest first (1 → 5). Example: `GET /media?status=completed&sort=rating&order=asc&page=2`.
- `sort=rating` without `order` returns highest first.
- The values of `sort` and `order` ignore case: `sort=Rating&order=DESC` works as `sort=rating&order=desc`. The status filter keeps its current behavior.
- Items without a rating are always included and always come after every rated item, in both directions.
- Items with the same rating come newest first. The unrated items at the end also come newest first.
- The order is fully determined, so paging through the list shows every item exactly once.
- The response format stays as it is now: `items`, `page`, `perPage`, `totalItems`, `totalPages`.

### With the status filter and pages

- Rating order combines with the status filter and with paging. The filter selects the items, rating order sorts them, and paging splits the sorted result into pages.
- The status filter and paging behave as they do now. The total item count and page count match those of the same request in the default order.

### Invalid requests

Each of these answers 400, with a message that explains what is wrong:

- `sort` with a value other than `rating`, such as `sort=title`.
- `order` with a value other than `asc` or `desc`.
- An empty value: `sort=` or `order=`.
- A repeated parameter, such as `order=asc&order=desc`.
- `order` without `sort=rating`. The message says that `order` works only with `sort=rating`.

Also:

- An unknown query parameter is still ignored, as now.

### API description

- The `/docs` description covers rating order: `sort` and `order`, both directions and the default, case handling, where unrated items go, and the 400 answers above.

### Project documents

- After the feature is built, the Browsing line in `PRD.md` adds sorting by rating with unrated items last, in one short phrase.

## Edge cases

- **No item has a rating** (for example, the status filter is `planned` or `in_progress`): rating order returns the items newest first, the same as the default order.
- **Every item has the same rating:** the items come newest first.
- **A page past the last one:** the answer is the same as for the default order today.
- **An empty list:** the answer is the same as for the default order today.

## Out of scope

- Sorting by any field other than rating, such as title, type, status, completion date or creation date.
- Sorting by several fields chosen by the client.
- A different default order.
- Filtering by type. It is a separate roadmap task.
- Any change to the rating rules: range, which items have a rating, or whether it is required.
- Any change to the response format or to the status filter, including its case handling.

## Open questions

None. If a new one comes up, add it here and ask the user before you pick an answer.
