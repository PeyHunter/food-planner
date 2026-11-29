import { expect, test } from "@playwright/test";
import { addDays, mondayOf } from "../src/shared/week.ts";
import { e2ePasswords } from "./passwords.ts";

// Eight weeks ahead, so no other spec plans the same days. Lunch shows on every week while it is on, so this runs alone.
const weeksAhead = 8;
const recipe = (title: string, meals: string[], feeds: number, lines: { amount: number; unit: string; ingredient: string; note: string }[] = []) => ({
  title,
  feeds,
  meals,
  types: ["Vegetables"],
  tags: [],
  ageFromMonths: null,
  ageToMonths: null,
  lines,
  steps: [],
});

test("turn lunch on, fill the lunches, keep stew for Tuesday, change the madder, and turn it off again", async ({ page }) => {
  const stamp = Date.now();
  const stew = `Beef stew ${stamp}`;
  const egg = `Egg rye ${stamp}`;

  await page.goto("/");
  await page.getByLabel("Name").fill("peyton");
  await page.getByLabel("Password").fill(e2ePasswords.peyton);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();

  try {
    // The Meals switch on Profile.
    await page.getByRole("link", { name: "Profile" }).click();
    const meals = page.getByRole("region", { name: "Meals" });
    await meals.getByRole("switch", { name: "Plan lunch" }).check();
    await expect.poll(async () => (await (await page.request.get("/api/kitchen/meals")).json()) as unknown).toEqual({ lunch: true, breakfast: false });
    await page.getByRole("button", { name: "Back" }).click();

    const stewMade = await page.request.post("/api/recipes", { data: recipe(stew, ["dinner"], 4, [{ amount: 400, unit: "g", ingredient: `Beef ${stamp}`, note: "" }]) });
    const { id: stewId } = (await stewMade.json()) as { id: string };
    await page.request.post("/api/recipes", { data: recipe(egg, ["lunch"], 1) });
    await page.request.post("/api/recipes", { data: recipe(`Herring rye ${stamp}`, ["lunch"], 1) });

    const today = await page.evaluate(() => {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    });
    const monday = addDays(mondayOf(today), 7 * weeksAhead);
    await page.request.put(`/api/plan/days/${monday}`, { data: { dinnerRecipeId: stewId } });

    await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Week" }).click();
    for (let week = 0; week < weeksAhead; week++) await page.getByRole("button", { name: "Next week" }).click();
    const tuesday = page.getByRole("listitem", { name: "Tuesday" });
    const wednesday = page.getByRole("listitem", { name: "Wednesday" });
    const saturday = page.getByRole("listitem", { name: "Saturday" });
    await expect(wednesday.getByRole("button", { name: /^Lunch on Wednesday: Nothing yet/ })).toBeVisible();
    await expect(saturday.getByRole("button", { name: "Add lunch on Saturday" })).toBeVisible();

    await page.getByRole("button", { name: "Fill empty lunches" }).click();
    await expect(page.getByRole("region", { name: "Lunches" }).getByRole("status")).toHaveText("Filled 5 lunches, 1 with leftovers.");
    await expect(tuesday.getByRole("button", { name: `Lunch on Tuesday: Leftovers: ${stew}` })).toBeVisible();
    // Monday's dinner is cooked for two more: 400 g for 4.
    const list = await (await page.request.get(`/api/shopping/${monday}?days=${monday}`)).json();
    const beef = list.sections.flatMap((section: { lines: { ingredient: { name: string }; amount: number }[] }) => section.lines).find((line: { ingredient: { name: string } }) => line.ingredient.name === `Beef ${stamp}`);
    expect(beef.amount).toBe(400);

    // Clear Wednesday, then add one madder: one slice each for two people, then one more.
    await wednesday.getByRole("button", { name: /^Lunch on Wednesday/ }).click();
    let sheet = page.getByRole("dialog", { name: "Lunch on Wednesday" });
    await sheet.getByRole("button", { name: "Clear" }).click();
    await expect(sheet).toBeHidden();
    await expect(wednesday.getByRole("button", { name: /^Lunch on Wednesday: Nothing yet/ })).toBeVisible();
    await wednesday.getByRole("button", { name: /^Lunch on Wednesday/ }).click();
    sheet = page.getByRole("dialog", { name: "Lunch on Wednesday" });
    await sheet.getByRole("region", { name: "Rygbrødsmadder" }).getByRole("button", { name: new RegExp(egg) }).click();
    const slices = sheet.getByRole("group", { name: `Slices of ${egg}` });
    await expect(slices).toContainText("2 slices");
    await slices.getByRole("button", { name: `One more of ${egg}` }).click();
    await expect(slices).toContainText("3 slices");
    await sheet.getByRole("button", { name: "Close" }).click();
    await expect(wednesday.getByRole("button", { name: `Lunch on Wednesday: ${egg}` })).toBeVisible();

    // Lunch has its own people.
    await wednesday.getByRole("button", { name: "One more person at lunch on Wednesday" }).click();
    await expect(wednesday.getByRole("group", { name: "People at lunch on Wednesday" })).toContainText("3");
    await expect(wednesday.getByRole("group", { name: "People on Wednesday" })).toContainText("2");

    await saturday.getByRole("button", { name: "Add lunch on Saturday" }).click();
    await expect(saturday.getByRole("button", { name: /^Lunch on Saturday: Nothing yet/ })).toBeVisible();

    page.once("dialog", (dialog) => void dialog.accept());
    await page.getByRole("button", { name: "New lunch week" }).click();
    await expect(page.getByRole("region", { name: "Lunches" }).getByRole("status")).toHaveText(/^Filled 5 lunches, 1 with leftovers\./);
  } finally {
    await page.request.put("/api/kitchen/meals", { data: { lunch: false, breakfast: false } });
  }

  // Off again: the week is dinner only.
  await page.reload();
  await expect(page.getByRole("button", { name: /^Lunch on/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Fill empty lunches" })).toHaveCount(0);
});
