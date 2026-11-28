import { randomUUID } from "node:crypto";
import { cp, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import pg from "pg";
import { migrate as runMigrations } from "drizzle-orm/node-postgres/migrator";
import { connectDatabase, migrate } from "../src/server/db.ts";
import { expect, inject, test } from "vitest";
import type { Recipe, RecipeInput, RecipeSummary } from "../src/shared/recipes.ts";
import { parseInput } from "../src/server/recipes.ts";
import { createTestApp, startingUsers } from "./support/test-app.ts";

const toast: RecipeInput = { title: "Toast", feeds: 1, meals: ["breakfast"], types: ["Vegetarian"], tags: [], ageFromMonths: null, ageToMonths: null, lines: [], steps: [] };

async function loggedIn() {
  const app = await createTestApp();
  const { cookie } = await app.logIn("peyton", startingUsers[0]!.password);
  const call = (path: string, method = "GET", body?: unknown) =>
    app.request(path, { method, headers: { cookie: cookie!, ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const [kitchen] = await app.query<{ id: string }>("select id from kitchens");
  return { app, call, kitchenId: kitchen!.id };
}

test("a recipe needs at least one known meal; old clients that send none get dinner", () => {
  expect(parseInput({ ...toast, meals: ["dinner", "breakfast", "dinner"] })).toMatchObject({ meals: ["breakfast", "dinner"] });
  expect(parseInput({ ...toast, meals: undefined })).toMatchObject({ meals: ["dinner"] });
  expect(parseInput({ ...toast, meals: [] })).toEqual({ error: "Pick at least one meal." });
  expect(parseInput({ ...toast, meals: ["supper"] })).toEqual({ error: "Pick breakfast, lunch or dinner." });
  expect(parseInput({ ...toast, sourceUrl: "javascript:alert(1)" })).toEqual({ error: "The source link must start with https://" });
});

test("meals and the source link are saved and come back on the recipe and the list", async () => {
  const { call } = await loggedIn();
  const response = await call("/api/recipes", "POST", { ...toast, meals: ["breakfast", "lunch"], sourceUrl: "https://example.com/toast" });
  expect(response.status).toBe(201);
  const { id } = (await response.json()) as { id: string };
  expect(await (await call(`/api/recipes/${id}`)).json()).toMatchObject({ meals: ["breakfast", "lunch"], sourceUrl: "https://example.com/toast" } satisfies Partial<Recipe>);
  const [summary] = (await (await call("/api/recipes")).json()) as RecipeSummary[];
  expect(summary!.meals).toEqual(["breakfast", "lunch"]);
});

test("a hidden category leaves the category list but stays on its recipes, and comes back when shown", async () => {
  const { call } = await loggedIn();
  const { id } = (await (await call("/api/recipes", "POST", { ...toast, types: ["Vegetables", "Tapas"] })).json()) as { id: string };
  expect(await (await call("/api/categories/hidden")).json()).toEqual([]);

  for (const category of ["Tapas", "Vegetables"]) expect((await call("/api/categories/hidden", "PUT", { category, hidden: true })).status).toBe(200);
  expect(await (await call("/api/categories/hidden")).json()).toEqual(["Vegetables", "Tapas"]);
  expect(await (await call("/api/categories")).json()).toEqual(["Fish", "Meat", "Chicken", "Vegetarian"]);
  expect(((await (await call(`/api/recipes/${id}`)).json()) as Recipe).types).toEqual(["Vegetables", "Tapas"]);
  // A rule on Vegetables: the week says it is hidden so the screen can warn.
  const week = (await (await call("/api/plan/weeks/2026-03-02")).json()) as { categories: string[]; hiddenCategories: string[] };
  expect(week.hiddenCategories).toEqual(["Vegetables", "Tapas"]);
  expect(week.categories).not.toContain("Vegetables");

  expect(await (await call("/api/categories/hidden", "PUT", { category: "Tapas", hidden: false })).json()).toEqual(["Vegetables"]);
  expect(await (await call("/api/categories")).json()).toContain("Tapas");
  expect((await call("/api/categories/hidden", "PUT", { category: "", hidden: true })).status).toBe(400);
  expect((await call("/api/categories/hidden", "PUT", { category: "Fish" })).status).toBe(400);
});

// 0017: the age range alone marks baby food. "for Runi" recipes without a range get 6 to 36 months; the tag goes.
test("the for Runi tag turns into an age range and is gone; old recipes are dinners", async () => {
  const name = `test_${randomUUID().replaceAll("-", "")}`;
  const admin = new pg.Client({ connectionString: `${inject("postgresUrl")}/postgres` });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.end();
  const database = connectDatabase(`${inject("postgresUrl")}/${name}`);
  const before = await mkdtemp(join(inject("scratchDir"), "drizzle-0016-"));
  await cp("drizzle", before, { recursive: true });
  const journal = JSON.parse(await readFile(join(before, "meta/_journal.json"), "utf8"));
  journal.entries = journal.entries.filter((entry: { idx: number }) => entry.idx <= 16);
  await writeFile(join(before, "meta/_journal.json"), JSON.stringify(journal));
  await runMigrations(database.db, { migrationsFolder: before });

  const query = async (text: string, values: unknown[] = []) => (await database.db.$client.query(text, values)).rows;
  const [kitchen] = await query(`INSERT INTO kitchens (name) VALUES ('K') RETURNING id`);
  const add = async (title: string, from: number | null, tags: string[]) => {
    const [row] = await query(`INSERT INTO recipes (kitchen_id, title, feeds, age_from_months, age_to_months) VALUES ($1, $2, 2, $3, $3) RETURNING id`, [kitchen!.id, title, from]);
    for (const tag of tags) await query(`INSERT INTO recipe_tags (recipe_id, tag) VALUES ($1, $2)`, [row!.id, tag]);
  };
  await add("Tagged", null, ["for Runi", "freezable"]);
  await add("Tagged with range", 9, ["for Runi"]);
  await add("Grown-up", null, ["freezable"]);
  await migrate(database);

  expect(await query(`SELECT title, age_from_months, age_to_months, meals FROM recipes ORDER BY age_from_months NULLS FIRST`)).toEqual([
    { title: "Grown-up", age_from_months: null, age_to_months: null, meals: ["dinner"] },
    { title: "Tagged", age_from_months: 6, age_to_months: 36, meals: ["dinner"] },
    { title: "Tagged with range", age_from_months: 9, age_to_months: 9, meals: ["dinner"] },
  ]);
  expect(await query(`SELECT tag FROM recipe_tags ORDER BY tag`)).toEqual([{ tag: "freezable" }, { tag: "freezable" }]);
  await expect(query(`UPDATE recipes SET meals = '{}'`)).rejects.toThrow();
  await expect(query(`UPDATE recipes SET meals = '{supper}'`)).rejects.toThrow();
  await database.close();
});
