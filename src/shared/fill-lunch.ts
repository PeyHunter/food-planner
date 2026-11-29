import { translate } from "./i18n.ts";
import type { Language } from "./profile.ts";
import type { Meal } from "./recipes.ts";
import { addDays, isChildRecipe } from "./week.ts";

export type LunchRecipe = {
  id: string;
  title: string;
  meals: Meal[];
  types: readonly string[];
  tags: readonly string[];
  ageFromMonths: number | null;
  ageToMonths: number | null;
  /** The ingredients it uses, to prefer madder that use up what the week leaves over. */
  ingredientIds: string[];
};
export type LunchDinner = { title: string; types: readonly string[]; tags: readonly string[] };
/** planned: the lunch has a row already. recipeIds: its dishes now. */
export type LunchDay = { date: string; people: number; planned: boolean; recipeIds: string[] };
export type FillLunchInput = {
  /** "empty" fills only lunches with no row; "all" replaces every one. */
  mode: "empty" | "all";
  /** Monday to Friday, in order. */
  days: LunchDay[];
  /** The dishes of the lunch the day before the first day, so Monday doesn't repeat Sunday. */
  before: string[];
  /** The dinner on each date, and on the day before the first; missing or null when empty, away or from the freezer. */
  dinners: Record<string, LunchDinner | null>;
  recipes: LunchRecipe[];
  /** Ingredients the week's shopping already leaves over. */
  spare: string[];
  language?: Language;
};
/** A lunch as Fill writes it: leftovers (leftoverPortions set, no items) or dishes. */
export type LunchFill = { date: string; leftoverPortions: number | null; items: { recipeId: string; portions: number }[] };
export type FillLunchResult = { fills: LunchFill[]; note: string };

const stretchWords = /soup|suppe|stew|gryde|pasta/i;

/** A dinner worth cooking more of for lunch: it freezes, or it is a soup, stew or pasta. */
export const canStretch = (dinner: LunchDinner) =>
  dinner.tags.some((tag) => tag.toLowerCase() === "freezable") || [dinner.title, ...dinner.types, ...dinner.tags].some((word) => stretchWords.test(word));

/** Two madder per person is one slice of each of two recipes; a recipe feeds one with two slices. */
export const madderShare = 0.5;

/**
 * Plans Monday to Friday lunches, in order. Leftovers when the dinner the night before can stretch, one portion per
 * person. Otherwise two different lunch recipes, half a portion per person each, never one the day before had. Recipes
 * used least so far this week come first, then those using the most ingredients the week leaves over, then by title. With only one recipe left, it feeds
 * everyone; with none, the day stays empty.
 */
export function fillLunches({ mode, days, before, dinners, recipes, spare, language = "en" }: FillLunchInput): FillLunchResult {
  const tr = (text: string, values?: Record<string, string | number>) => translate(language, text, values);
  const spareSet = new Set(spare);
  const usesSpare = (recipe: LunchRecipe) => new Set(recipe.ingredientIds.filter((id) => spareSet.has(id))).size;
  const ranked = recipes
    .filter((recipe) => recipe.meals.includes("lunch") && !isChildRecipe(recipe))
    .map((recipe) => ({ recipe, score: usesSpare(recipe) }))
    .sort((a, b) => b.score - a.score || a.recipe.title.localeCompare(b.recipe.title) || a.recipe.id.localeCompare(b.recipe.id))
    .map(({ recipe }) => recipe);

  const fills: LunchFill[] = [];
  let open = 0;
  let empty = 0;
  let yesterday = before;
  // Least used this week first, so the week spreads over every lunch recipe instead of swapping two pairs.
  const used = new Map<string, number>();
  const count = (id: string) => used.get(id) ?? 0;
  const note = (ids: string[]) => ids.forEach((id) => used.set(id, count(id) + 1));
  for (const day of days) {
    if (mode === "empty" && day.planned) {
      yesterday = day.recipeIds;
      note(day.recipeIds);
      continue;
    }
    open++;
    const dinner = dinners[addDays(day.date, -1)];
    if (dinner && canStretch(dinner)) {
      fills.push({ date: day.date, leftoverPortions: day.people, items: [] });
      yesterday = [];
      continue;
    }
    const picks = ranked
      .filter((recipe) => !yesterday.includes(recipe.id))
      .sort((a, b) => count(a.id) - count(b.id))
      .slice(0, 2);
    if (!picks.length) {
      empty++;
      yesterday = [];
      continue;
    }
    const portions = picks.length === 2 ? day.people * madderShare : day.people;
    fills.push({ date: day.date, leftoverPortions: null, items: picks.map((recipe) => ({ recipeId: recipe.id, portions })) });
    yesterday = picks.map((recipe) => recipe.id);
    note(yesterday);
  }

  if (!open) return { fills, note: tr("Nothing to fill. Every lunch is already planned.") };
  if (!fills.length) return { fills, note: tr("No lunch recipes yet. Give a recipe the Lunch meal.") };
  const leftovers = fills.filter((fill) => fill.leftoverPortions !== null).length;
  const parts = [tr(fills.length === 1 ? "Filled 1 lunch" : "Filled {n} lunches", { n: fills.length })];
  if (leftovers) parts.push(tr(leftovers === 1 ? "1 with leftovers" : "{n} with leftovers", { n: leftovers }));
  const still = empty ? ` ${tr(empty === 1 ? "1 lunch still empty: give more recipes the Lunch meal." : "{n} lunches still empty: give more recipes the Lunch meal.", { n: empty })}` : "";
  return { fills, note: `${parts.join(", ")}.${still}` };
}
