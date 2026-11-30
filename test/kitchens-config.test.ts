import { expect, test } from "vitest";
import { kitchenConfigs, readKitchens } from "../src/server/kitchens-config.ts";
import { annaKitchenExtras } from "../src/shared/extra-recipes.ts";

const home = { PEYTON_PASSWORD: "a", RONJA_PASSWORD: "b" };

test("only the home kitchen is made while no other passwords are set", () => {
  expect(readKitchens(home)).toEqual([
    { name: "Our kitchen", kids: ["Runi Lee"], language: "en", starter: false,
      usualBreakfasts: {
        peyton: [{ ingredient: "Egg", amount: 3, unit: "pcs" }, { ingredient: "Greek yogurt", amount: 150, unit: "g" }],
        ronja: [{ ingredient: "Egg", amount: 3, unit: "pcs" }, { ingredient: "Vegan yogurt", amount: 150, unit: "g" }],
      },
      people: [{ username: "peyton", password: "a" }, { username: "ronja", password: "b" }] },
  ]);
});

test("only the home kitchen gets usual breakfasts", () => {
  const all = Object.fromEntries(kitchenConfigs.flatMap((kitchen) => kitchen.logins).map((login) => [`${login.toUpperCase()}_PASSWORD`, "x"]));
  const ready = readKitchens(all);
  if ("error" in ready) throw new Error(ready.error);
  expect(ready.filter((kitchen) => kitchen.usualBreakfasts).map((kitchen) => kitchen.name)).toEqual(["Our kitchen"]);
});

test("the home kitchen's passwords must be set", () => {
  expect(readKitchens({ PEYTON_PASSWORD: "a" })).toEqual({ error: "PEYTON_PASSWORD and RONJA_PASSWORD must all be set. They are the starting passwords for the logins." });
});

test("valdemar and anna get a Danish kitchen with Vilje and Konrad and starter recipes", () => {
  const ready = readKitchens({ ...home, VALDEMAR_PASSWORD: "c", ANNA_PASSWORD: "d" });
  expect(ready).toContainEqual({
    name: "Valdemar og Annas køkken",
    kids: ["Vilje", "Konrad"],
    language: "da",
    starter: true,
    people: [{ username: "valdemar", password: "c" }, { username: "anna", password: "d" }],
  });
});

test("a kitchen with only some of its passwords set is an error", () => {
  expect(readKitchens({ ...home, VALDEMAR_PASSWORD: "c" })).toEqual({ error: "Set all of VALDEMAR_PASSWORD, ANNA_PASSWORD, or none." });
});

test("kid-free kitchens stay kid-free and English", () => {
  const ready = readKitchens({ ...home, MARIEKE_PASSWORD: "m" });
  expect(ready).toContainEqual({ name: "Marieke's kitchen", kids: [], language: "en", starter: true, people: [{ username: "marieke", password: "m" }] });
});

test("no login is in two kitchens", () => {
  const logins = kitchenConfigs.flatMap((kitchen) => kitchen.logins);
  expect(new Set(logins).size).toBe(logins.length);
});

test("both Anna kitchens get the five extra recipes", () => {
  const ready = readKitchens({ ...home, ANNAD_PASSWORD: "c", MATHIAS_PASSWORD: "d", ANNAK_PASSWORD: "e", JACOB_PASSWORD: "f" });
  expect(ready).toContainEqual(
    expect.objectContaining({
      name: "Anna D and Mathias's kitchen",
      people: [
        { username: "annad", password: "c", displayName: "Anna D" },
        { username: "mathias", password: "d" },
      ],
      extras: annaKitchenExtras,
    }),
  );
  expect(ready).toContainEqual(
    expect.objectContaining({
      name: "Anna K and Jacob's kitchen",
      people: [
        { username: "annak", password: "e", displayName: "Anna K" },
        { username: "jacob", password: "f" },
      ],
      extras: annaKitchenExtras,
    }),
  );
  expect(annaKitchenExtras).toHaveLength(5);
  expect(annaKitchenExtras.map((recipe) => recipe.title)).toContain("Lytkens lasagne");
});
