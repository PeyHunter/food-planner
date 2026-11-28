import { expect, test } from "vitest";
import type { RecipeSummary } from "../src/shared/recipes.ts";
import { shelves } from "../src/shared/shelves.ts";

const recipe = (title: string, extra: Partial<RecipeSummary> = {}): RecipeSummary => ({
  id: title,
  title,
  feeds: 2,
  minutes: null,
  ageFromMonths: null,
  ageToMonths: null,
  meals: ["dinner"],
  types: [],
  tags: [],
  mainPhoto: null,
  lastMadeOn: null,
  timesMade: 0,
  ...extra,
});

const madder = ["Æggemad", "Sildemad", "Laksemad"].map((title) => recipe(title, { meals: ["lunch"], types: ["Vegetarian", "Rygbrødsmadder"] }));
const book = [
  recipe("Porridge", { meals: ["breakfast"], types: ["Vegetarian"] }),
  recipe("Omelette", { meals: ["breakfast", "lunch"], types: ["Vegetarian"] }),
  ...madder,
  recipe("Lasagne", { types: ["Meat"], tags: ["freezable"] }),
  recipe("Carrot mash", { types: ["Vegetables"], ageFromMonths: 6, ageToMonths: 12, tags: ["freezable"] }),
  recipe("Tapas 1", { types: ["Tapas"] }),
  recipe("Tapas 2", { types: ["Tapas"] }),
];
const ids = (list: { id: string }[]) => list.map((each) => each.id);

const grownUps = book.filter((each) => each.ageFromMonths == null);

test("shelves come from the answers: meals, big custom categories, the child, the freezer", () => {
  const rows = shelves(grownUps, { hidden: [], child: { name: "Runi Lee", recipes: book } });
  expect(rows.map((row) => row.id)).toEqual(["meal:breakfast", "meal:lunch", "type:Rygbrødsmadder", "child", "freezer"]);
  expect(ids(rows[0]!.recipes)).toEqual(["Porridge", "Omelette"]);
  expect(ids(rows[1]!.recipes)).toEqual(["Omelette", ...ids(madder)]);
  expect(rows[2]!.label).toBe("Rygbrødsmadder");
  // Tapas has only two recipes, so no shelf of its own.
  expect(rows[3]).toMatchObject({ label: "{name}'s food", values: { name: "Runi Lee" } });
  expect(ids(rows[3]!.recipes)).toEqual(["Carrot mash"]);
  // Baby food stays on her own shelf, not on the grown-ups' freezer shelf.
  expect(ids(rows[4]!.recipes)).toEqual(["Lasagne"]);
});

test("no child shelf without kids, no shelf for a hidden category, and no empty shelves", () => {
  expect(shelves(book, { hidden: ["Rygbrødsmadder"] }).map((row) => row.id)).toEqual(["meal:breakfast", "meal:lunch", "freezer"]);
  expect(shelves([recipe("Plain dinner")], { hidden: [], child: { name: "Vilje", recipes: [recipe("Plain dinner")] } })).toEqual([]);
});
