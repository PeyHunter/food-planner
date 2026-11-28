import { expect, test } from "vitest";
import type { RecipeInput } from "../src/shared/recipes.ts";
import type { ShoppingView } from "../src/shared/shopping.ts";
import type { WeekView } from "../src/shared/week.ts";
import { createTestApp, startingUsers } from "./support/test-app.ts";

// The test clock says 2026-03-01, a Sunday.
const monday = "2026-03-02";
const tuesday = "2026-03-03";
const days = ["2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05", "2026-03-06", "2026-03-07", "2026-03-08"];

const recipe = (title: string, extra: Partial<RecipeInput> = {}): RecipeInput => ({
  title,
  feeds: 4,
  meals: ["dinner"],
  types: ["Vegetables"],
  tags: [],
  ageFromMonths: null,
  ageToMonths: null,
  lines: [],
  steps: [],
  ...extra,
});
const line = (amount: number, unit: "g" | "pcs", ingredient: string) => ({ amount, unit, ingredient, note: "" });

async function loggedIn() {
  const app = await createTestApp();
  const { cookie } = await app.logIn("peyton", startingUsers[0]!.password);
  const call = (path: string, method = "GET", body?: unknown) =>
    app.request(path, {
      method,
      headers: { cookie: cookie!, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const create = async (input: RecipeInput) => ((await (await call("/api/recipes", "POST", input)).json()) as { id: string }).id;
  const week = async (date = monday) => (await (await call(`/api/plan/weeks/${date}`)).json()) as WeekView;
  const shopping = async (dates = days) => {
    const list = (await (await call(`/api/shopping/${monday}?days=${dates.join(",")}`)).json()) as ShoppingView;
    return Object.fromEntries(list.sections.flatMap((section) => section.lines).map((one) => [one.ingredient.name, one.amount]));
  };
  const lunchOn = () => call("/api/kitchen/meals", "PUT", { lunch: true });
  return { app, call, create, week, shopping, lunchOn };
}

test("Meals start with dinner only, and the switch turns lunch and breakfast on and off", async () => {
  const { call } = await loggedIn();
  expect(await (await call("/api/kitchen/meals")).json()).toEqual({ lunch: false, breakfast: false });
  expect(await (await call("/api/kitchen/meals", "PUT", { lunch: true })).json()).toEqual({ lunch: true, breakfast: false });
  expect(await (await call("/api/kitchen/meals", "PUT", { breakfast: true })).json()).toEqual({ lunch: true, breakfast: true });
  expect(await (await call("/api/kitchen/meals")).json()).toEqual({ lunch: true, breakfast: true });
  expect((await call("/api/kitchen/meals", "PUT", { lunch: "yes" })).status).toBe(400);
  expect(await (await call("/api/kitchen/meals", "PUT", { lunch: false, breakfast: false })).json()).toEqual({ lunch: false, breakfast: false });
});

test("a kitchen's meals always hold dinner and nothing else", async () => {
  const { app } = await loggedIn();
  expect((await app.query("select meals from kitchens"))[0]).toEqual({ meals: ["dinner"] });
  await expect(app.query("update kitchens set meals = '{lunch}'")).rejects.toThrow(/kitchens_meals/);
  await expect(app.query("update kitchens set meals = '{dinner,snack}'")).rejects.toThrow(/kitchens_meals/);
});

test("a kitchen with the meals off gets exactly the dinner week, and lunch routes say it is off", async () => {
  const { call, create, week } = await loggedIn();
  const soup = await create(recipe("Soup"));
  await call(`/api/plan/days/${monday}`, "PUT", { dinnerRecipeId: soup });
  const view = await week();
  expect(Object.keys(view.days[0]!).sort()).toEqual(["away", "children", "date", "dinner", "extraPortions", "fromFreezer", "people", "sides"]);
  expect(Object.keys(view.days[0]!.children[0]!).sort()).toEqual(["childId", "fromFreezer", "kind", "recipe"]);

  for (const [path, method, body] of [
    [`/api/plan/days/${tuesday}/meals/lunch`, "PUT", { people: 3 }],
    [`/api/plan/days/${tuesday}/meals/lunch/items`, "POST", { recipeId: soup, portions: 1 }],
    [`/api/plan/days/${tuesday}/meals/breakfast/items/0`, "DELETE", undefined],
    [`/api/plan/weeks/${monday}/lunches`, "POST", { mode: "empty" }],
  ] as const) {
    const response = await call(path, method, body);
    expect(response.status).toBe(400);
    expect(((await response.json()) as { error: string }).error).toMatch(/is off in this kitchen/);
  }
  expect((await call(`/api/plan/days/${tuesday}/meals/dinner`, "PUT", { people: 3 })).status).toBe(400);
});

test("a lunch holds several dishes, each with its portions, and its own people", async () => {
  const { call, create, week, lunchOn } = await loggedIn();
  await lunchOn();
  const egg = await create(recipe("Egg rye", { meals: ["lunch"], feeds: 1 }));
  const herring = await create(recipe("Herring rye", { meals: ["lunch"], feeds: 1 }));

  const fresh = await week();
  expect(fresh.days[0]!.lunch).toEqual({ planned: false, people: 2, items: [], leftoverPortions: null, fromFreezer: false, recipe: null, away: null, lastNight: null });
  expect(fresh.days[0]!.breakfast).toBeUndefined();
  expect(fresh.days[0]!.children[0]!.lunch).toEqual({ kind: "empty", recipe: null, fromFreezer: false });

  expect((await call(`/api/plan/days/${tuesday}/meals/lunch`, "PUT", { people: 3 })).status).toBe(204);
  expect((await call(`/api/plan/days/${tuesday}/meals/lunch/items`, "POST", { recipeId: egg, portions: 1.5 })).status).toBe(204);
  expect((await call(`/api/plan/days/${tuesday}/meals/lunch/items`, "POST", { recipeId: herring, portions: null })).status).toBe(204);
  expect((await call(`/api/plan/days/${tuesday}/meals/lunch/items/1`, "PUT", { portions: 2 })).status).toBe(204);
  let lunch = (await week()).days[1]!.lunch!;
  expect(lunch).toMatchObject({ planned: true, people: 3 });
  expect(lunch.items.map((item) => [item.position, item.recipe.title, item.portions])).toEqual([
    [0, "Egg rye", 1.5],
    [1, "Herring rye", 2],
  ]);
  expect((await week()).days[1]!.people).toBe(2);

  expect((await call(`/api/plan/days/${tuesday}/meals/lunch/items`, "POST", { recipeId: egg, portions: 0.3 })).status).toBe(400);
  expect((await call(`/api/plan/days/${tuesday}/meals/lunch/items`, "POST", { recipeId: egg, portions: 0 })).status).toBe(400);
  expect((await call(`/api/plan/days/${tuesday}/meals/lunch/items/7`, "PUT", { portions: 1 })).status).toBe(404);
  expect((await call(`/api/plan/days/${tuesday}/meals/lunch/items`, "POST", { recipeId: "00000000-0000-0000-0000-000000000000", portions: 1 })).status).toBe(404);
  expect((await call(`/api/plan/days/${tuesday}/meals/lunch`, "PUT", { people: 0 })).status).toBe(400);
  expect((await call(`/api/plan/days/${tuesday}/meals/lunch`, "PUT", {})).status).toBe(400);
  expect((await call(`/api/plan/days/${tuesday}/meals/soup`, "PUT", { people: 2 })).status).toBe(400);

  expect((await call(`/api/plan/days/${tuesday}/meals/lunch/items/0`, "DELETE")).status).toBe(204);
  lunch = (await week()).days[1]!.lunch!;
  expect(lunch.items.map((item) => item.recipe.title)).toEqual(["Herring rye"]);
  expect((await call(`/api/plan/days/${tuesday}/meals/lunch`, "DELETE")).status).toBe(204);
  expect((await week()).days[1]!.lunch).toMatchObject({ planned: false, items: [] });
});

test("leftovers scale the dinner before on the shopping list, and rule out dishes and the freezer", async () => {
  const { call, create, week, shopping, lunchOn } = await loggedIn();
  await lunchOn();
  const stew = await create(recipe("Stew", { lines: [line(400, "g", "Carrots")] }));
  const rye = await create(recipe("Cheese rye", { meals: ["lunch"], feeds: 1, lines: [line(2, "pcs", "Rye slices")] }));

  // No dinner on Monday yet, so Tuesday's lunch can't be its leftovers.
  expect((await call(`/api/plan/days/${tuesday}/meals/lunch`, "PUT", { leftoverPortions: 2 })).status).toBe(409);
  await call(`/api/plan/days/${monday}`, "PUT", { dinnerRecipeId: stew });
  expect((await week()).days[1]!.lunch!.lastNight).toMatchObject({ title: "Stew" });
  expect((await shopping()).Carrots).toBe(200);

  await call(`/api/plan/days/${tuesday}/meals/lunch/items`, "POST", { recipeId: rye, portions: 1 });
  expect((await shopping()).Carrots).toBe(200);
  expect((await shopping())["Rye slices"]).toBe(2);

  expect((await call(`/api/plan/days/${tuesday}/meals/lunch`, "PUT", { leftoverPortions: 2 })).status).toBe(204);
  expect((await week()).days[1]!.lunch).toMatchObject({ leftoverPortions: 2, items: [] });
  const list = await shopping();
  expect(list.Carrots).toBe(400);
  expect(list["Rye slices"]).toBeUndefined();
  // Shopping for Monday alone still cooks Tuesday's leftovers.
  expect((await shopping([monday])).Carrots).toBe(400);
  expect((await shopping([tuesday])).Carrots).toBeUndefined();

  // Adding a dish again ends the leftovers.
  await call(`/api/plan/days/${tuesday}/meals/lunch/items`, "POST", { recipeId: rye, portions: 1 });
  expect((await week()).days[1]!.lunch).toMatchObject({ leftoverPortions: null, items: [{ recipe: { title: "Cheese rye" } }] });
  expect((await shopping()).Carrots).toBe(200);

  expect((await call(`/api/plan/days/${tuesday}/meals/lunch`, "PUT", { leftoverPortions: 1, away: { kind: "out", note: "" } })).status).toBe(400);
});

test("a lunch from the freezer takes one portion out, buys nothing, and gives it back when it changes", async () => {
  const { call, create, week, shopping, lunchOn } = await loggedIn();
  await lunchOn();
  const soup = await create(recipe("Pea soup", { tags: ["freezable"], lines: [line(500, "g", "Peas")] }));
  const rye = await create(recipe("Egg rye", { meals: ["lunch"], feeds: 1 }));
  await call(`/api/freezer/${soup}`, "POST", { add: 1 });
  const count = async () => ((await week()).freezer.find((item) => item.recipe.id === soup)?.count ?? 0);

  await call(`/api/plan/days/${tuesday}/meals/lunch/items`, "POST", { recipeId: rye, portions: 1 });
  expect((await call(`/api/plan/days/${tuesday}/meals/lunch`, "PUT", { freezerRecipeId: soup })).status).toBe(204);
  expect(await count()).toBe(0);
  expect((await week()).days[1]!.lunch).toMatchObject({ fromFreezer: true, recipe: { title: "Pea soup" }, items: [] });
  expect((await shopping()).Peas).toBeUndefined();
  expect((await call(`/api/plan/days/${monday}/meals/lunch`, "PUT", { freezerRecipeId: soup })).status).toBe(409);

  await call(`/api/plan/days/${tuesday}/meals/lunch/items`, "POST", { recipeId: rye, portions: 1 });
  expect(await count()).toBe(1);
  expect((await week()).days[1]!.lunch).toMatchObject({ fromFreezer: false, recipe: null });

  await call(`/api/plan/days/${tuesday}/meals/lunch`, "PUT", { freezerRecipeId: soup });
  expect(await count()).toBe(0);
  await call(`/api/plan/days/${tuesday}/meals/lunch`, "DELETE");
  expect(await count()).toBe(1);
});

test("Runi Lee gets lunch lines with her dinner choices and her own freezer", async () => {
  const { call, create, week, shopping, lunchOn } = await loggedIn();
  await lunchOn();
  const mash = await create(recipe("Cod mash", { ageFromMonths: 6, ageToMonths: 36, lines: [line(100, "g", "Cod")] }));
  const purée = await create(recipe("Pear purée", { ageFromMonths: 6, ageToMonths: 36 }));
  const runi = (await week()).children[0]!.id;
  await call(`/api/children/${runi}/freezer/${purée}`, "POST", { add: 2 });

  expect((await call(`/api/plan/days/${tuesday}/meals/lunch/children/${runi}`, "PUT", { kind: "recipe", recipeId: mash })).status).toBe(204);
  expect((await call(`/api/plan/days/${monday}/meals/lunch/children/${runi}`, "PUT", { kind: "recipe", recipeId: purée, fromFreezer: true })).status).toBe(204);
  const view = await week();
  expect(view.days[1]!.children[0]!.lunch).toMatchObject({ kind: "recipe", recipe: { title: "Cod mash" }, fromFreezer: false });
  expect(view.days[0]!.children[0]!.lunch).toMatchObject({ kind: "recipe", fromFreezer: true });
  expect(view.days[1]!.children[0]!.kind).toBe("empty");
  expect(view.childFreezer[runi]![0]!.count).toBe(1);
  // A child recipe is one serving as written: a quarter of a recipe for 4.
  expect((await shopping()).Cod).toBe(25);
  expect((await call(`/api/plan/days/${monday}/meals/breakfast/children/${runi}`, "PUT", { kind: "empty" })).status).toBe(400);
});

test("Fill empty lunches: leftovers after a stew, two madder otherwise, and New lunch week replaces them all", async () => {
  const { call, create, week, shopping, lunchOn } = await loggedIn();
  await lunchOn();
  const stew = await create(recipe("Beef stew", { lines: [line(400, "g", "Beef")] }));
  const egg = await create(recipe("Egg rye", { meals: ["lunch"], feeds: 1 }));
  await create(recipe("Herring rye", { meals: ["lunch"], feeds: 1 }));
  await create(recipe("Shrimp rye", { meals: ["lunch"], feeds: 1 }));
  await call(`/api/plan/days/${monday}`, "PUT", { dinnerRecipeId: stew });
  await call(`/api/plan/days/${"2026-03-04"}/meals/lunch/items`, "POST", { recipeId: egg, portions: 2 });

  const filled = await call(`/api/plan/weeks/${monday}/lunches`, "POST", { mode: "empty" });
  expect(filled.status).toBe(200);
  expect(((await filled.json()) as { note: string }).note).toBe("Filled 4 lunches, 1 with leftovers.");
  let view = await week();
  const lunches = view.days.map((day) => (day.lunch!.leftoverPortions ? `leftovers ${day.lunch!.leftoverPortions}` : day.lunch!.items.map((item) => `${item.recipe.title} ${item.portions}`).join(", ")));
  expect(lunches).toEqual(["Egg rye 1, Herring rye 1", "leftovers 2", "Egg rye 2", "Herring rye 1, Shrimp rye 1", "Egg rye 2", "", ""]);
  expect((await shopping()).Beef).toBe(400);

  const fresh = await call(`/api/plan/weeks/${monday}/lunches`, "POST", { mode: "all" });
  expect(((await fresh.json()) as { note: string }).note).toBe("Filled 5 lunches, 1 with leftovers.");
  view = await week();
  expect(view.days.slice(0, 5).map((day) => day.lunch!.items.map((item) => item.recipe.title).join(", "))).toEqual(["Egg rye, Herring rye", "", "Egg rye, Herring rye", "Shrimp rye", "Egg rye, Herring rye"]);
  expect(view.days.slice(5).every((day) => !day.lunch!.planned)).toBe(true);
  expect((await call(`/api/plan/weeks/${monday}/lunches`, "POST", { mode: "some" })).status).toBe(400);
  // Monday's lunch could be Sunday's leftovers, but Sunday had no dinner.
  expect(view.days[0]!.lunch!.lastNight).toBeNull();
});

test("Create week and the rules leave lunch alone", async () => {
  const { call, create, week, lunchOn } = await loggedIn();
  await lunchOn();
  const fishRye = await create(recipe("Salmon rye", { meals: ["lunch"], feeds: 1, types: ["Fish"] }));
  await call(`/api/plan/days/${monday}/meals/lunch/items`, "POST", { recipeId: fishRye, portions: 1 });
  const view = await week();
  expect(view.rules.find((rule) => rule.sentence === "Adults: Fish at least 1 a week")).toMatchObject({ count: 0 });
  await call(`/api/plan/weeks/${monday}/create`, "POST", {});
  expect((await week()).days[0]!.lunch!.items.map((item) => item.recipe.title)).toEqual(["Salmon rye"]);
});
