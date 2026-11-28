import { mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { expect, inject, test } from "vitest";
import type { RecipeInput } from "../src/shared/recipes.ts";
import { rygbrodRecipes, type RygbrodRecipe } from "../src/shared/rygbrod-recipes.ts";
import type { OpenUrl } from "../src/server/link-recipe.ts";
import { photoStore } from "../src/server/photos.ts";
import { parseInput } from "../src/server/recipes.ts";
import { addRygbrodOnce } from "../src/server/starter-recipes.ts";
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

test("rygbrødsmadder go in once, skip titles the kitchen has, and get their photo from the source", async () => {
  const { app, call, kitchenId } = await loggedIn();
  const jpeg = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#c84" } }).jpeg().toBuffer();
  const opened: string[] = [];
  const open: OpenUrl = async (url) => {
    opened.push(url.href);
    if (url.href.includes("broken")) throw new Error("404");
    return { url, type: "image/jpeg", body: jpeg };
  };
  const base = rygbrodRecipes[0]!;
  const named = (title: string, imageUrl: string): RygbrodRecipe => ({ imageUrl, da: { ...base.da, title }, en: { ...base.en, title } });
  const list = [named("Æggemad med tomat", "https://example.com/egg.jpg"), named("Sildemad", "https://example.com/broken.jpg"), named("Tunmousse", "https://example.com/tun.jpg")];
  await call("/api/recipes", "POST", { ...toast, title: "tunmousse", types: ["rygbrødsmadder"] });
  const store = photoStore(await mkdtemp(join(inject("scratchDir"), "rygbrod-")));

  const first = await addRygbrodOnce(app.database, store, kitchenId, "en", { list, open });
  expect(first.added).toBe(2);
  // The broken photo is logged and skipped; the other one is saved.
  expect(await first.photos).toBe(1);
  expect(opened).toEqual(["https://example.com/egg.jpg", "https://example.com/broken.jpg"]);

  const rows = await app.query<{ title: string; meals: string[]; source_url: string | null; main: boolean }>(
    `select title, meals, source_url, exists (select 1 from photos p where p.recipe_id = r.id and p.role = 'main') as main from recipes r`,
  );
  expect(rows).toHaveLength(3);
  expect(rows).toEqual(expect.arrayContaining([
    { title: "Sildemad", meals: ["lunch"], source_url: base.en.sourceUrl, main: false },
    { title: "tunmousse", meals: ["breakfast"], source_url: null, main: false },
    { title: "Æggemad med tomat", meals: ["lunch"], source_url: base.en.sourceUrl, main: true },
  ]));

  // The kitchen's own spelling of the category is reused, so there is one shelf, not two.
  const types = await app.query<{ type: string }>(`select distinct type from recipe_types where type ilike 'rygbrødsmadder' order by type`);
  expect(types).toEqual([{ type: "rygbrødsmadder" }]);

  // Deleted ones don't come back: the seed is recorded.
  await app.query(`delete from recipes where title = 'Sildemad'`);
  const again = await addRygbrodOnce(app.database, store, kitchenId, "en", { list, open });
  expect(again.added).toBe(0);
  expect(await again.photos).toBe(0);
  expect(await app.query(`select seed from kitchen_seeds where kitchen_id = $1`, [kitchenId])).toEqual([{ seed: "rygbrod-2026-11" }]);
});

test("every rygbrødsmad passes the recipe form's own checks in both languages", () => {
  for (const recipe of rygbrodRecipes) for (const input of [recipe.da, recipe.en]) expect(parseInput(input)).toEqual(input);
});

