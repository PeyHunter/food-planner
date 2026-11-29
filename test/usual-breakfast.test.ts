import { expect, test } from "vitest";
import { kitchenConfigs } from "../src/server/kitchens-config.ts";
import { addUsualBreakfastsOnce } from "../src/server/usual-breakfast.ts";
import type { UsualPerson } from "../src/shared/usual-breakfast.ts";
import { createTestApp, startingUsers } from "./support/test-app.ts";

const homeUsuals = kitchenConfigs.find((kitchen) => kitchen.home)!.usualBreakfasts!;

async function loggedIn() {
  const app = await createTestApp();
  const { cookie } = await app.logIn("peyton", startingUsers[0]!.password);
  const call = (path: string, method = "GET", body?: unknown) =>
    app.request(path, { method, headers: { cookie: cookie!, ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const [kitchen] = await app.query<{ id: string }>("select id from kitchens");
  const usuals = async () => (await (await call("/api/kitchen/usual-breakfasts")).json()) as UsualPerson[];
  return { app, call, kitchenId: kitchen!.id, usuals };
}

test("the home kitchen's usual breakfasts go in once, reuse ingredients by name, and leave breakfast off", async () => {
  const { app, call, kitchenId, usuals } = await loggedIn();
  // The kitchen already has "egg" from a recipe; the seed reuses it instead of making "Egg".
  await call("/api/recipes", "POST", { title: "Omelette", feeds: 2, meals: ["breakfast"], types: ["Vegetarian"], tags: [], ageFromMonths: null, ageToMonths: null, lines: [{ amount: 4, unit: "pcs", ingredient: "egg", note: "" }], steps: [] });

  expect(await addUsualBreakfastsOnce(app.database, kitchenId, homeUsuals)).toBe(true);
  const [peyton, ronja] = await usuals();
  expect(peyton!.who).toMatchObject({ name: "Peyton" });
  expect(peyton!.items).toEqual([
    { position: 0, ingredient: "egg", amount: 3, unit: "pcs" },
    { position: 1, ingredient: "Greek yogurt", amount: 150, unit: "g" },
  ]);
  expect(ronja!.items).toEqual([
    { position: 0, ingredient: "egg", amount: 3, unit: "pcs" },
    { position: 1, ingredient: "Vegan yogurt", amount: 150, unit: "g" },
  ]);
  expect(await app.query(`select name, shop_section from ingredients order by lower(name)`)).toEqual([
    { name: "egg", shop_section: "Dairy" },
    { name: "Greek yogurt", shop_section: "Dairy" },
    { name: "Vegan yogurt", shop_section: "Dairy" },
  ]);
  expect(await (await call("/api/kitchen/meals")).json()).toEqual({ lunch: false, breakfast: false });

  // Emptied once, it stays empty: the seed is recorded.
  await call(`/api/kitchen/usual-breakfasts/user/${"userId" in peyton!.who ? peyton!.who.userId : ""}`, "PUT", { items: [] });
  expect(await addUsualBreakfastsOnce(app.database, kitchenId, homeUsuals)).toBe(false);
  expect((await usuals())[0]!.items).toEqual([]);
  expect(await app.query(`select seed from kitchen_seeds where seed like 'usual%'`)).toEqual([{ seed: "usual-breakfast-2026-11" }]);
});

test("each login and each child has a usual breakfast, empty until set, and PUT replaces it", async () => {
  const { call, usuals } = await loggedIn();
  const people = await usuals();
  const child = (people[2]!.who as { childId: string }).childId;
  expect(people.map((person) => [person.who.name, person.items])).toEqual([
    ["Peyton", []],
    ["Ronja", []],
    ["Runi Lee", []],
  ]);
  const ronja = (people[1]!.who as { userId: string }).userId;

  const saved = await call(`/api/kitchen/usual-breakfasts/user/${ronja}`, "PUT", { items: [{ ingredient: " Oats ", amount: 60, unit: "g" }, { ingredient: "Milk", amount: 2, unit: "dl" }] });
  expect(saved.status).toBe(200);
  expect(await saved.json()).toEqual({
    who: { userId: ronja, name: "Ronja" },
    items: [
      { position: 0, ingredient: "Oats", amount: 60, unit: "g" },
      { position: 1, ingredient: "Milk", amount: 2, unit: "dl" },
    ],
  });
  await call(`/api/kitchen/usual-breakfasts/user/${ronja}`, "PUT", { items: [{ ingredient: "Banana", amount: 1, unit: "pcs" }] });
  expect((await call(`/api/kitchen/usual-breakfasts/child/${child}`, "PUT", { items: [{ ingredient: "Banana", amount: 0.5, unit: "pcs" }] })).status).toBe(200);
  expect((await usuals()).map((person) => person.items.map((item) => item.ingredient))).toEqual([[], ["Banana"], ["Banana"]]);
});

test("PUT checks the person and every item", async () => {
  const { call, usuals } = await loggedIn();
  const peyton = ((await usuals())[0]!.who as { userId: string }).userId;
  const put = async (path: string, body: unknown) => {
    const response = await call(`/api/kitchen/usual-breakfasts/${path}`, "PUT", body);
    return [response.status, ((await response.json()) as { error?: string }).error];
  };
  const item = { ingredient: "Egg", amount: 3, unit: "pcs" };

  expect(await put(`pet/${peyton}`, { items: [item] })).toEqual([400, "Pick a person or a child."]);
  expect(await put(`user/00000000-0000-4000-8000-000000000000`, { items: [item] })).toEqual([404, "No such person in your kitchen."]);
  expect(await put(`child/${peyton}`, { items: [item] })).toEqual([404, "No such child."]);
  expect(await put(`user/${peyton}`, {})).toEqual([400, "Send the breakfast as a list of items."]);
  expect(await put(`user/${peyton}`, { items: [{ ...item, ingredient: " " }] })).toEqual([400, "Every item needs an ingredient."]);
  expect(await put(`user/${peyton}`, { items: [{ ...item, amount: 0 }] })).toEqual([400, "The amount for Egg must be a number above 0."]);
  expect(await put(`user/${peyton}`, { items: [{ ...item, amount: "3" }] })).toEqual([400, "The amount for Egg must be a number above 0."]);
  expect(await put(`user/${peyton}`, { items: [{ ...item, unit: "cups" }] })).toEqual([400, "Pick a unit for Egg."]);
  expect(await put(`user/${peyton}`, { items: [item, { ...item, ingredient: "egg" }] })).toEqual([400, "egg is in the list twice."]);
  expect(await put(`user/${peyton}`, { items: Array.from({ length: 9 }, (_, n) => ({ ...item, ingredient: `Thing ${n}` })) })).toEqual([400, "A usual breakfast can have at most 8 things."]);
  expect((await usuals())[0]!.items).toEqual([]);
});

test("an ingredient in a usual breakfast can't be deleted", async () => {
  const { app, call, usuals } = await loggedIn();
  const peyton = ((await usuals())[0]!.who as { userId: string }).userId;
  await call(`/api/kitchen/usual-breakfasts/user/${peyton}`, "PUT", { items: [{ ingredient: "Skyr", amount: 200, unit: "g" }] });
  const [skyr] = await app.query<{ id: string }>(`select id from ingredients where name = 'Skyr'`);
  const response = await call(`/api/ingredients/${skyr!.id}`, "DELETE");
  expect(response.status).toBe(409);
  expect(((await response.json()) as { error: string }).error).toBe("Skyr is in a usual breakfast, so it can't be deleted. Take it out on your profile first.");
});
