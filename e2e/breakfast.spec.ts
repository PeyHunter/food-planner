import { expect, test } from "@playwright/test";
import { addDays, mondayOf } from "../src/shared/week.ts";
import { e2ePasswords } from "./passwords.ts";

// Nine weeks ahead, so no other spec plans the same days. Breakfast shows on every week while it is on, so this runs alone.
const weeksAhead = 9;
type Line = { ingredient: { name: string }; amount: number; meals: string[] };

test("turn breakfast on, add to Peyton's usual breakfast, skip a day on the Week, and bring the usual back", async ({ page }) => {
  const stamp = Date.now();
  const banana = `Banana ${stamp}`;

  await page.goto("/");
  await page.getByLabel("Name").fill("peyton");
  await page.getByLabel("Password").fill(e2ePasswords.peyton);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  const before = (await (await page.request.get("/api/kitchen/usual-breakfasts")).json()) as { who: { userId?: string; name: string }; items: { ingredient: string; amount: number; unit: string }[] }[];
  const peytonBefore = before.find((person) => person.who.name === "Peyton")!;

  try {
    await page.getByRole("link", { name: "Profile" }).click();
    const meals = page.getByRole("region", { name: "Meals" });
    await meals.getByRole("switch", { name: "Plan breakfast" }).check();
    // The home kitchen starts with eggs and yogurt.
    const peyton = meals.getByRole("region", { name: "Peyton's usual breakfast" });
    await expect(peyton.getByLabel("Peyton: ingredient 1", { exact: true })).toHaveValue("Egg");
    await expect(peyton.getByRole("textbox", { name: "Peyton: amount 1" })).toHaveValue("3");
    await expect(meals.getByRole("region", { name: "Ronja's usual breakfast" }).getByLabel("Ronja: ingredient 2", { exact: true })).toHaveValue("Vegan yogurt");

    await peyton.getByRole("button", { name: "+ Add" }).click();
    await peyton.getByLabel("Peyton: ingredient 3", { exact: true }).fill(banana);
    await peyton.getByRole("textbox", { name: "Peyton: amount 3" }).fill("1");
    await peyton.getByRole("combobox", { name: "Peyton: unit 3" }).selectOption("pcs");
    await peyton.getByRole("button", { name: "Save Peyton's breakfast" }).click();
    await expect(peyton.getByRole("button", { name: "Save Peyton's breakfast" })).toBeHidden();
    await page.getByRole("button", { name: "Back" }).click();

    const today = await page.evaluate(() => {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    });
    const monday = addDays(mondayOf(today), 7 * weeksAhead);
    const bananas = async () => {
      const list = await (await page.request.get(`/api/shopping/${monday}?days=${[0, 1, 2, 3, 4, 5, 6].map((n) => addDays(monday, n)).join(",")}`)).json();
      return list.sections.flatMap((section: { lines: Line[] }) => section.lines).find((line: Line) => line.ingredient.name === banana) as Line | undefined;
    };
    expect((await bananas())?.amount).toBe(7);

    await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Week" }).click();
    for (let week = 0; week < weeksAhead; week++) await page.getByRole("button", { name: "Next week" }).click();
    const wednesday = page.getByRole("listitem", { name: "Wednesday" });
    await expect(wednesday.getByRole("button", { name: /^Breakfast on Wednesday: Usual \(\d\)/ })).toBeVisible();

    await wednesday.getByRole("button", { name: /^Breakfast on Wednesday/ }).click();
    let sheet = page.getByRole("dialog", { name: "Breakfast on Wednesday" });
    await expect(sheet.getByRole("button", { name: "Usual", exact: true })).toHaveAttribute("aria-pressed", "true");
    await sheet.getByRole("button", { name: "Skip this day" }).click();
    await expect(sheet).toBeHidden();
    await expect(wednesday.getByRole("button", { name: "Breakfast on Wednesday: Skipped" })).toBeVisible();
    const skipped = await bananas();
    expect(skipped?.amount).toBe(6);
    expect(skipped?.meals.filter((meal) => meal.startsWith("Wed · Breakfast"))).toEqual([]);

    await wednesday.getByRole("button", { name: /^Breakfast on Wednesday/ }).click();
    sheet = page.getByRole("dialog", { name: "Breakfast on Wednesday" });
    await sheet.getByRole("button", { name: "Usual", exact: true }).click();
    await expect(wednesday.getByRole("button", { name: /^Breakfast on Wednesday: Usual \(\d\)/ })).toBeVisible();
    expect((await bananas())?.amount).toBe(7);
  } finally {
    await page.request.put(`/api/kitchen/usual-breakfasts/user/${peytonBefore.who.userId}`, { data: { items: peytonBefore.items } });
    await page.request.put("/api/kitchen/meals", { data: { lunch: false, breakfast: false } });
  }
});
