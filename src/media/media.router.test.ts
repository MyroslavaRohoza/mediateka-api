import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { app } from "../app.ts";
import { prisma } from "../db/prisma.ts";

// An agent keeps the session cookie between requests, like a browser.
let agent = request.agent(app);

beforeEach(async () => {
  // Sessions and media items are deleted together with their user.
  await prisma.user.deleteMany();

  agent = request.agent(app);
  await agent
    .post("/auth/register")
    .send({ email: "user@example.com", password: "password123" });
});

describe("POST /media", () => {
  it("creates an item with the planned status by default", async () => {
    const res = await agent
      .post("/media")
      .send({ title: "Dune", type: "book" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: "Dune",
      type: "book",
      status: "planned",
      rating: null,
      completedAt: null,
    });
  });

  it("sets the completion date when creating a completed item", async () => {
    await agent
      .post("/media")
      .send({ title: "Dune", type: "book", status: "completed", rating: 5 });

    const item = await prisma.mediaItem.findFirstOrThrow();
    expect(item.completedAt).toBeInstanceOf(Date);
  });

  it("rejects an item without a title", async () => {
    const res = await agent.post("/media").send({ type: "book" });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.title");
  });
});

describe("GET /media/:id", () => {
  it("returns an item by id", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.get(`/media/${item.id}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: item.id, title: "Dune" });
  });

  it("returns 404 for an item that does not exist", async () => {
    const res = await agent.get("/media/999999");

    expect(res.status).toBe(404);
  });
});

describe("PATCH /media/:id", () => {
  it("updates the title of an item", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent
      .patch(`/media/${item.id}`)
      .send({ title: "Dune Messiah" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ title: "Dune Messiah", type: "book" });
  });

  it("rejects an empty update", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.patch(`/media/${item.id}`).send({});

    expect(res.status).toBe(400);
  });
});

describe("DELETE /media/:id", () => {
  it("deletes an item", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.delete(`/media/${item.id}`);

    expect(res.status).toBe(204);
    expect(await prisma.mediaItem.count()).toBe(0);
  });
});

describe("GET /media", () => {
  it("returns 401 without a session", async () => {
    const res = await request(app).get("/media");

    expect(res.status).toBe(401);
  });

  it("lists the newest items first by default", async () => {
    await agent.post("/media").send({ title: "First", type: "book" });
    await agent.post("/media").send({ title: "Second", type: "book" });
    await agent.post("/media").send({ title: "Third", type: "book" });

    const res = await agent.get("/media");

    expect(res.body).toMatchObject({
      items: [{ title: "Third" }, { title: "Second" }, { title: "First" }],
    });
  });

  it("filters items by status", async () => {
    await agent
      .post("/media")
      .send({ title: "Dune", type: "book", status: "completed" });
    await agent
      .post("/media")
      .send({ title: "Hades", type: "game", status: "planned" });

    const res = await agent.get("/media?status=completed");

    expect(res.body).toMatchObject({
      items: [{ title: "Dune" }],
      totalItems: 1,
    });
  });

  it("returns the requested page with the totals", async () => {
    await agent.post("/media").send({ title: "First", type: "book" });
    await agent.post("/media").send({ title: "Second", type: "book" });
    await agent.post("/media").send({ title: "Third", type: "book" });

    const res = await agent.get("/media?page=2&perPage=2");

    expect(res.body).toMatchObject({
      items: [{ title: "First" }],
      page: 2,
      perPage: 2,
      totalItems: 3,
      totalPages: 2,
    });
  });

  it("rejects an invalid page number", async () => {
    const res = await agent.get("/media?page=0");

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.page");
  });
});

describe("GET /media sorted by rating", () => {
  type Seed = { title: string; status?: string; rating?: number };

  // Creates the items in order, so the last one is the newest.
  async function seed(items: Seed[]): Promise<void> {
    for (const item of items) {
      await agent.post("/media").send({ type: "book", ...item });
    }
  }

  function titles(res: request.Response): string[] {
    return (res.body as { items: { title: string }[] }).items.map(
      (item) => item.title,
    );
  }

  // Oldest first: unrated items mixed among the rated ones, two ties.
  const mixed: Seed[] = [
    { title: "Three", status: "completed", rating: 3 },
    { title: "Planned", status: "planned" },
    { title: "Five old", status: "completed", rating: 5 },
    { title: "Unrated completed", status: "completed" },
    { title: "One", status: "completed", rating: 1 },
    { title: "Five new", status: "completed", rating: 5 },
    { title: "In progress", status: "in_progress" },
  ];
  const unratedNewestFirst = ["In progress", "Unrated completed", "Planned"];

  it("puts the highest rating first by default, unrated last", async () => {
    await seed(mixed);

    const res = await agent.get("/media?sort=rating");

    expect(res.status).toBe(200);
    expect(titles(res)).toEqual([
      "Five new",
      "Five old",
      "Three",
      "One",
      ...unratedNewestFirst,
    ]);
  });

  it("sorts by order=desc the same as the default", async () => {
    await seed(mixed);

    const byDefault = await agent.get("/media?sort=rating");
    const desc = await agent.get("/media?sort=rating&order=desc");

    expect(titles(desc)).toEqual(titles(byDefault));
  });

  it("puts the lowest rating first with order=asc, unrated still last", async () => {
    await seed(mixed);

    const res = await agent.get("/media?sort=rating&order=asc");

    expect(titles(res)).toEqual([
      "One",
      "Three",
      "Five new",
      "Five old",
      ...unratedNewestFirst,
    ]);
  });

  it("accepts sort and order in any case", async () => {
    await seed(mixed);

    const lower = await agent.get("/media?sort=rating&order=asc");
    const mixedCase = await agent.get("/media?sort=Rating&order=ASC");

    expect(mixedCase.status).toBe(200);
    expect(titles(mixedCase)).toEqual(titles(lower));
  });

  it("keeps the response format", async () => {
    await seed(mixed);

    const res = await agent.get("/media?sort=rating");

    expect(Object.keys(res.body as object).sort()).toEqual(
      ["items", "page", "perPage", "totalItems", "totalPages"].sort(),
    );
  });

  it("filters by status first, then sorts, then splits into pages", async () => {
    await seed(mixed);

    const sorted = await agent.get(
      "/media?status=completed&sort=rating&order=asc&page=2&perPage=2",
    );
    const unsorted = await agent.get(
      "/media?status=completed&page=2&perPage=2",
    );

    expect(titles(sorted)).toEqual(["Five new", "Five old"]);
    expect(sorted.body).toMatchObject({
      page: 2,
      perPage: 2,
      totalItems: 5,
      totalPages: 3,
    });
    expect(unsorted.body).toMatchObject({ totalItems: 5, totalPages: 3 });
  });

  it("shows every item exactly once across pages", async () => {
    await seed(mixed);

    const pages = await Promise.all(
      [1, 2, 3, 4].map((page) =>
        agent.get(`/media?sort=rating&perPage=2&page=${page}`),
      ),
    );
    const all = await agent.get("/media?sort=rating");

    expect(pages.flatMap(titles)).toEqual(titles(all));
  });

  it("returns newest first when no item has a rating", async () => {
    await seed(mixed);

    const sorted = await agent.get("/media?status=planned&sort=rating");
    const unsorted = await agent.get("/media?status=planned");

    expect(titles(sorted)).toEqual(titles(unsorted));
  });

  it("returns newest first when every item has the same rating", async () => {
    await seed([
      { title: "Old", status: "completed", rating: 4 },
      { title: "Middle", status: "completed", rating: 4 },
      { title: "New", status: "completed", rating: 4 },
    ]);

    const res = await agent.get("/media?sort=rating&order=asc");

    expect(titles(res)).toEqual(["New", "Middle", "Old"]);
  });

  it("returns an empty list the same way as the default order", async () => {
    const sorted = await agent.get("/media?sort=rating");
    const unsorted = await agent.get("/media");

    expect(sorted.status).toBe(200);
    expect(sorted.body).toEqual(unsorted.body);
  });

  it("returns a page past the last one the same way as the default order", async () => {
    await seed(mixed);

    const sorted = await agent.get("/media?sort=rating&page=9");
    const unsorted = await agent.get("/media?page=9");

    expect(sorted.status).toBe(200);
    expect(sorted.body).toEqual(unsorted.body);
  });

  it("ignores unknown query parameters", async () => {
    await seed(mixed);

    const withUnknown = await agent.get("/media?sort=rating&type=movie");
    const without = await agent.get("/media?sort=rating");

    expect(titles(withUnknown)).toEqual(titles(without));
  });

  it.each([
    ["an unsupported sort field", "sort=title", "sort"],
    ["an unknown direction", "sort=rating&order=up", "order"],
    ["an empty sort", "sort=", "sort"],
    ["an empty order", "sort=rating&order=", "order"],
    ["a repeated sort", "sort=rating&sort=rating", "sort"],
    ["a repeated order", "sort=rating&order=asc&order=desc", "order"],
  ])("rejects %s", async (_case, query, field) => {
    const res = await agent.get(`/media?${query}`);

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty(`errors.${field}`);
  });

  it("explains that a parameter is repeated", async () => {
    const res = await agent.get("/media?sort=rating&order=asc&order=desc");

    expect(res.body).toEqual({
      message: "order: Give this parameter only once",
      errors: { order: ["Give this parameter only once"] },
    });
  });

  it("rejects order without sort=rating", async () => {
    const res = await agent.get("/media?order=asc");

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      message: "order: Works only with sort=rating",
      errors: { order: ["Works only with sort=rating"] },
    });
  });
});

describe("another user's items", () => {
  beforeEach(async () => {
    const otherAgent = request.agent(app);
    await otherAgent
      .post("/auth/register")
      .send({ email: "other@example.com", password: "password123" });
    await otherAgent.post("/media").send({ title: "Hades", type: "game" });
  });

  it("returns 404 when reading another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.get(`/media/${item.id}`);

    expect(res.status).toBe(404);
  });

  it("returns 404 and changes nothing when updating another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.patch(`/media/${item.id}`).send({ title: "Mine" });

    expect(res.status).toBe(404);
    expect(await prisma.mediaItem.findFirstOrThrow()).toEqual(item);
  });

  it("returns 404 and keeps the item when deleting another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.delete(`/media/${item.id}`);

    expect(res.status).toBe(404);
    expect(await prisma.mediaItem.count()).toBe(1);
  });

  it("lists only the user's own items", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });

    const res = await agent.get("/media");

    expect(res.body).toMatchObject({
      items: [{ title: "Dune" }],
      totalItems: 1,
    });
  });
});
