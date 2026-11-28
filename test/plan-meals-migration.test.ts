import { randomUUID } from "node:crypto";
import { cp, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import pg from "pg";
import { migrate as runMigrations } from "drizzle-orm/node-postgres/migrator";
import { expect, inject, test } from "vitest";
import { connectDatabase, migrate } from "../src/server/db.ts";

// 0018 keys the plan by (day, meal). Every old day becomes that day's dinner, exactly, and the old tables go.
test("plan days, side dishes and child days become dinner rows", async () => {
  const name = `test_${randomUUID().replaceAll("-", "")}`;
  const admin = new pg.Client({ connectionString: `${inject("postgresUrl")}/postgres` });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.end();
  const database = connectDatabase(`${inject("postgresUrl")}/${name}`);
  const before = await mkdtemp(join(inject("scratchDir"), "drizzle-0017-"));
  await cp("drizzle", before, { recursive: true });
  const journal = JSON.parse(await readFile(join(before, "meta/_journal.json"), "utf8"));
  journal.entries = journal.entries.filter((entry: { idx: number }) => entry.idx <= 17);
  await writeFile(join(before, "meta/_journal.json"), JSON.stringify(journal));
  await runMigrations(database.db, { migrationsFolder: before });

  const query = async (text: string, values: unknown[] = []) => (await database.db.$client.query(text, values)).rows;
  const [{ id: kitchen }] = (await query(`INSERT INTO kitchens (name) VALUES ('K') RETURNING id`)) as [{ id: string }];
  const recipe = async (title: string) => ((await query(`INSERT INTO recipes (kitchen_id, title, feeds) VALUES ($1, $2, 2) RETURNING id`, [kitchen, title]))[0] as { id: string }).id;
  const [soup, pie, salad, mash] = [await recipe("Soup"), await recipe("Pie"), await recipe("Salad"), await recipe("Mash")];
  const [{ id: runi }] = (await query(`INSERT INTO children (kitchen_id, name) VALUES ($1, 'Runi') RETURNING id`, [kitchen])) as [{ id: string }];

  await query(
    `INSERT INTO plan_days (kitchen_id, date, people, dinner_recipe_id, from_freezer, away_kind, away_note) VALUES
      ($1, '2026-03-02', 3, $2, false, null, ''),
      ($1, '2026-03-03', 2, $3, true, null, ''),
      ($1, '2026-03-04', 4, null, false, 'out', 'At Isabel''s'),
      ($1, '2026-03-05', 5, null, false, null, '')`,
    [kitchen, soup, pie],
  );
  await query(`INSERT INTO plan_sides (kitchen_id, date, position, recipe_id) VALUES ($1, '2026-03-02', 0, $2), ($1, '2026-03-02', 1, $3), ($1, '2026-03-03', 0, $2)`, [kitchen, salad, mash]);
  await query(
    `INSERT INTO child_days (child_id, date, kind, recipe_id, from_freezer) VALUES
      ($1, '2026-03-02', 'same-as-dinner', null, false),
      ($1, '2026-03-03', 'recipe', $2, true),
      ($1, '2026-03-04', 'empty', null, false)`,
    [runi, mash],
  );
  await migrate(database);

  expect(await query(`SELECT kitchen_id, date::text, meal, people, recipe_id, from_freezer, away_kind, away_note, leftover_portions FROM plan_meals ORDER BY date`)).toEqual([
    { kitchen_id: kitchen, date: "2026-03-02", meal: "dinner", people: 3, recipe_id: soup, from_freezer: false, away_kind: null, away_note: "", leftover_portions: null },
    { kitchen_id: kitchen, date: "2026-03-03", meal: "dinner", people: 2, recipe_id: pie, from_freezer: true, away_kind: null, away_note: "", leftover_portions: null },
    { kitchen_id: kitchen, date: "2026-03-04", meal: "dinner", people: 4, recipe_id: null, from_freezer: false, away_kind: "out", away_note: "At Isabel's", leftover_portions: null },
    { kitchen_id: kitchen, date: "2026-03-05", meal: "dinner", people: 5, recipe_id: null, from_freezer: false, away_kind: null, away_note: "", leftover_portions: null },
  ]);
  expect(await query(`SELECT kitchen_id, date::text, meal, position, recipe_id, portions FROM plan_items ORDER BY date, position`)).toEqual([
    { kitchen_id: kitchen, date: "2026-03-02", meal: "dinner", position: 0, recipe_id: salad, portions: null },
    { kitchen_id: kitchen, date: "2026-03-02", meal: "dinner", position: 1, recipe_id: mash, portions: null },
    { kitchen_id: kitchen, date: "2026-03-03", meal: "dinner", position: 0, recipe_id: salad, portions: null },
  ]);
  expect(await query(`SELECT child_id, date::text, meal, kind, recipe_id, from_freezer FROM child_meals ORDER BY date`)).toEqual([
    { child_id: runi, date: "2026-03-02", meal: "dinner", kind: "same-as-dinner", recipe_id: null, from_freezer: false },
    { child_id: runi, date: "2026-03-03", meal: "dinner", kind: "recipe", recipe_id: mash, from_freezer: true },
    { child_id: runi, date: "2026-03-04", meal: "dinner", kind: "empty", recipe_id: null, from_freezer: false },
  ]);
  expect(await query(`SELECT to_regclass('plan_days') AS a, to_regclass('plan_sides') AS b, to_regclass('child_days') AS c`)).toEqual([{ a: null, b: null, c: null }]);

  await expect(query(`INSERT INTO plan_meals (kitchen_id, date, meal) VALUES ($1, '2026-03-09', 'supper')`, [kitchen])).rejects.toThrow();
  await expect(query(`INSERT INTO plan_meals (kitchen_id, date, meal, leftover_portions) VALUES ($1, '2026-03-09', 'lunch', 0)`, [kitchen])).rejects.toThrow();
  await expect(query(`INSERT INTO plan_meals (kitchen_id, date, meal, people) VALUES ($1, '2026-03-09', 'lunch', 51)`, [kitchen])).rejects.toThrow();
  await query(`INSERT INTO plan_meals (kitchen_id, date, meal) VALUES ($1, '2026-03-02', 'lunch')`, [kitchen]);
  expect(await query(`SELECT people, from_freezer, away_note FROM plan_meals WHERE meal = 'lunch'`)).toEqual([{ people: 2, from_freezer: false, away_note: "" }]);
  await database.close();
});
