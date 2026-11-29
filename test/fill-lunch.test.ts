import { expect, test } from "vitest";
import { canStretch, fillLunches, type FillLunchInput, type LunchRecipe } from "../src/shared/fill-lunch.ts";
import { addDays } from "../src/shared/week.ts";

const monday = "2026-03-02";
const weekdays = [0, 1, 2, 3, 4].map((n) => addDays(monday, n));
const sunday = addDays(monday, -1);

const madder = (title: string, extra: Partial<LunchRecipe> = {}): LunchRecipe => ({
  id: title.toLowerCase(),
  title,
  meals: ["lunch"],
  types: [],
  tags: [],
  ageFromMonths: null,
  ageToMonths: null,
  ingredientIds: [],
  ...extra,
});
const egg = madder("Egg");
const herring = madder("Herring");
const cheese = madder("Cheese");
const shrimp = madder("Shrimp");

const input = (extra: Partial<FillLunchInput> = {}): FillLunchInput => ({
  mode: "all",
  days: weekdays.map((date) => ({ date, people: 2, planned: false, recipeIds: [] })),
  before: [],
  dinners: {},
  recipes: [egg, herring, cheese, shrimp],
  spare: [],
  ...extra,
});
const dinner = (title: string, types: string[] = [], tags: string[] = []) => ({ title, types, tags });

test("a soup, stew, pasta or freezable dinner can stretch; a plain one can't", () => {
  expect(canStretch(dinner("Tomato soup"))).toBe(true);
  expect(canStretch(dinner("Kartoffelsuppe"))).toBe(true);
  expect(canStretch(dinner("Oksegryde"))).toBe(true);
  expect(canStretch(dinner("Beef STEW"))).toBe(true);
  expect(canStretch(dinner("Bolognese", ["Pasta"]))).toBe(true);
  expect(canStretch(dinner("Lasagne", [], ["Freezable"]))).toBe(true);
  expect(canStretch(dinner("Salmon", ["Fish"], ["kid-friendly"]))).toBe(false);
});

test("two different madder a day, half a portion per person each, never the ones of the day before", () => {
  const { fills, note } = fillLunches(input({ days: weekdays.map((date) => ({ date, people: 3, planned: false, recipeIds: [] })) }));
  expect(fills.map((fill) => fill.items.map((item) => item.recipeId))).toEqual([
    ["cheese", "egg"],
    ["herring", "shrimp"],
    ["cheese", "egg"],
    ["herring", "shrimp"],
    ["cheese", "egg"],
  ]);
  expect(fills.every((fill) => fill.leftoverPortions === null && fill.items.every((item) => item.portions === 1.5))).toBe(true);
  expect(note).toBe("Filled 5 lunches.");
});

test("leftovers when the dinner before can stretch, one portion per person, Sunday's dinner for Monday", () => {
  const { fills, note } = fillLunches(input({ dinners: { [sunday]: dinner("Fish soup"), [weekdays[1]!]: dinner("Salmon"), [weekdays[2]!]: dinner("Chili", [], ["freezable"]) } }));
  expect(fills.map((fill) => [fill.date, fill.leftoverPortions, fill.items.map((item) => item.recipeId)])).toEqual([
    [weekdays[0], 2, []],
    [weekdays[1], null, ["cheese", "egg"]],
    [weekdays[2], null, ["herring", "shrimp"]],
    [weekdays[3], 2, []],
    [weekdays[4], null, ["cheese", "egg"]],
  ]);
  expect(note).toBe("Filled 5 lunches, 2 with leftovers.");
});

test("madder that use up what the week leaves over come first", () => {
  const withCress = madder("Shrimp", { ingredientIds: ["cress", "mayo"] });
  const { fills } = fillLunches(input({ recipes: [egg, herring, cheese, withCress], spare: ["mayo", "cress", "dill"] }));
  expect(fills[0]!.items.map((item) => item.recipeId)).toEqual(["shrimp", "cheese"]);
});

test("Monday avoids Sunday's lunch; only lunch recipes for grown-ups are used", () => {
  const baby = madder("Baby rye", { ageFromMonths: 8, ageToMonths: 24 });
  const dinnerOnly = madder("Apple pie", { meals: ["dinner"] });
  const { fills } = fillLunches(input({ before: ["cheese"], recipes: [baby, dinnerOnly, egg, herring, cheese] }));
  expect(fills[0]!.items.map((item) => item.recipeId)).toEqual(["egg", "herring"]);
});

test("empty fills only lunches with no row, and a planned day still counts as the day before", () => {
  const days = weekdays.map((date, index) => ({ date, people: 2, planned: index === 1, recipeIds: index === 1 ? ["cheese", "egg"] : [] }));
  const { fills } = fillLunches(input({ mode: "empty", days }));
  expect(fills.map((fill) => fill.date)).toEqual([weekdays[0], weekdays[2], weekdays[3], weekdays[4]]);
  expect(fills[1]!.items.map((item) => item.recipeId)).toEqual(["herring", "shrimp"]);
});

test("one recipe left feeds everyone; none leaves the day empty and says so", () => {
  const one = fillLunches(input({ recipes: [egg] }));
  expect(one.fills.every((fill) => fill.items.length === 1 && fill.items[0]!.recipeId === "egg" && fill.items[0]!.portions === 2)).toBe(true);
  expect(one.fills.map((fill) => fill.date)).toEqual([weekdays[0], weekdays[2], weekdays[4]]);
  expect(one.note).toBe("Filled 3 lunches. 2 lunches still empty: give more recipes the Lunch meal.");
  expect(fillLunches(input({ recipes: [] })).note).toBe("No lunch recipes yet. Give a recipe the Lunch meal.");
  expect(fillLunches(input({ mode: "empty", days: weekdays.map((date) => ({ date, people: 2, planned: true, recipeIds: [] })) })).note).toBe("Nothing to fill. Every lunch is already planned.");
});

test("the same input gives the same lunches", () => {
  const shuffled = input({ recipes: [shrimp, cheese, herring, egg] });
  expect(fillLunches(shuffled)).toEqual(fillLunches(input()));
});

test("the week spreads over every lunch recipe before any comes back", () => {
  const eight = ["A", "B", "C", "D", "E", "F", "G", "H"].map((title) => madder(title));
  const { fills } = fillLunches(input({ recipes: eight }));
  expect(fills.map((fill) => fill.items.map((item) => item.recipeId).join(""))).toEqual(["ab", "cd", "ef", "gh", "ab"]);
});
