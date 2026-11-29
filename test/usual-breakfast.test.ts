import { expect, test } from "vitest";
import { kitchenConfigs } from "../src/server/kitchens-config.ts";
import { addUsualBreakfastsOnce } from "../src/server/usual-breakfast.ts";
import type { ShoppingView } from "../src/shared/shopping.ts";
import type { UsualPerson } from "../src/shared/usual-breakfast.ts";
import type { WeekView } from "../src/shared/week.ts";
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

const monday = "2026-03-02";
const days = ["2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05", "2026-03-06", "2026-03-07", "2026-03-08"];

async function withUsuals() {
  const it = await loggedIn();
  await addUsualBreakfastsOnce(it.app.database, it.kitchenId, homeUsuals);
  const shopping = async () => {
    const list = (await (await it.call(`/api/shopping/${monday}?days=${days.join(",")}`)).json()) as ShoppingView;
    return Object.fromEntries(list.sections.flatMap((section) => section.lines).map((line) => [line.ingredient.name, { amount: line.amount, unit: line.unit, meals: line.meals, packs: line.packs, short: line.short }]));
  };
  const week = async () => (await (await it.call(`/api/plan/weeks/${monday}`)).json()) as WeekView;
  return { ...it, shopping, week };
}

test("with breakfast off, usual breakfasts add nothing and the Week has no breakfast line", async () => {
  const { shopping, week } = await withUsuals();
  expect(await shopping()).toEqual({});
  expect((await week()).days[0]!.breakfast).toBeUndefined();
});

test("with breakfast on, every day adds everyone's usual: 7 days of 3 eggs for two people is 42 eggs", async () => {
  const { call, shopping, week } = await withUsuals();
  await call("/api/kitchen/meals", "PUT", { breakfast: true });
  const list = await shopping();
  expect(list.Egg).toEqual({ amount: 42, unit: "pcs", meals: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => `${day} · Breakfast · Usual (Peyton, Ronja)`), packs: 4, short: "2 eggs short" });
  expect(list["Greek yogurt"]).toMatchObject({ meals: expect.arrayContaining(["Mon · Breakfast · Usual (Peyton)"]), amount: 1.05, unit: "kg" });
  expect(list["Vegan yogurt"]).toMatchObject({ amount: 1.05, unit: "kg" });
  expect((await week()).days.map((day) => day.breakfast!.usual)).toEqual([2, 2, 2, 2, 2, 2, 2]);
});

test("a breakfast dish on a day replaces the usuals, a skipped day adds nothing, and Usual brings them back", async () => {
  const { call, shopping, week } = await withUsuals();
  await call("/api/kitchen/meals", "PUT", { breakfast: true });
  const { id } = (await (
    await call("/api/recipes", "POST", { title: "Porridge", feeds: 1, meals: ["breakfast"], types: ["Vegetarian"], tags: [], ageFromMonths: null, ageToMonths: null, lines: [{ amount: 60, unit: "g", ingredient: "Oats", note: "" }], steps: [] })
  ).json()) as { id: string };
  expect((await call(`/api/plan/days/${days[0]}/meals/breakfast/items`, "POST", { recipeId: id, portions: null })).status).toBe(204);
  expect((await call(`/api/plan/days/${days[1]}/meals/breakfast`, "PUT", { away: { kind: "skip" } })).status).toBe(204);

  const list = await shopping();
  expect(list.Egg).toMatchObject({ amount: 30 });
  expect(list.Egg!.meals.filter((meal) => meal.startsWith("Mon"))).toEqual([]);
  expect(list.Oats).toMatchObject({ amount: 125, unit: "g", meals: ["Mon · Breakfast · Porridge"] });
  const [mon, tue, wed] = (await week()).days.map((day) => day.breakfast!);
  expect(mon!.items.map((item) => item.recipe.title)).toEqual(["Porridge"]);
  expect(tue!.away).toEqual({ kind: "skip", note: "" });
  expect(wed).toMatchObject({ planned: false, items: [], away: null, usual: 2 });

  // Usual is the same as clearing the day.
  await call(`/api/plan/days/${days[0]}/meals/breakfast`, "DELETE");
  await call(`/api/plan/days/${days[1]}/meals/breakfast`, "DELETE");
  expect((await shopping()).Egg).toMatchObject({ amount: 42 });
});

test("a changed people count keeps the usuals, and a child's own breakfast replaces only hers", async () => {
  const { call, shopping, usuals } = await withUsuals();
  await call("/api/kitchen/meals", "PUT", { breakfast: true });
  const child = ((await usuals())[2]!.who as { childId: string }).childId;
  await call(`/api/kitchen/usual-breakfasts/child/${child}`, "PUT", { items: [{ ingredient: "Egg", amount: 1, unit: "pcs" }] });
  await call(`/api/plan/days/${days[0]}/meals/breakfast`, "PUT", { people: 5 });
  expect((await shopping()).Egg).toMatchObject({ amount: 49 });
  await call(`/api/plan/days/${days[0]}/meals/breakfast/children/${child}`, "PUT", { kind: "same-as-dinner" });
  expect((await shopping()).Egg).toMatchObject({ amount: 48 });
});
