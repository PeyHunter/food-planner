import { localeOf, translate } from "./i18n.ts";
import type { Language } from "./profile.ts";
import { shopSections, type Meal, type ShopSection } from "./recipes.ts";
import { addDays, mondayOf, sameAsDinnerPortion } from "./week.ts";
import { convert, formatAmount, isMeasured, kindOf, roundUp, type Kind, type Unit } from "./units.ts";

export type ShoppingIngredient = {
  id: string;
  name: string;
  shopSection: ShopSection;
  packAmount: number | null;
  packUnit: Unit | null;
  /** Grams in one piece, when known: "3 tomatoes" then fills 500 g bags, and "300 g lemon" counts lemons. */
  pieceGrams?: number | null;
  alwaysAtHome: boolean;
};
export type ShoppingRecipe = {
  title: string;
  feeds: number;
  lines: { amount: number | null; unit: Unit | null; ingredient: ShoppingIngredient }[];
};
export type ShoppingDay = {
  date: string;
  people: number;
  /** Children eating "same as dinner": each adds half a portion. */
  sameAsDinner: number;
  dinner: ShoppingRecipe | null;
  /** More dishes for the same dinner, for the same people. */
  sides?: ShoppingRecipe[];
  /** A child's own dish; dinner unless the meal says otherwise. */
  childMeals: { childName: string; recipe: ShoppingRecipe; meal?: Meal }[];
  /** Portions the dinner makes on top, for the next day's lunch or breakfast leftovers. */
  leftovers?: { meal: Meal; portions: number }[];
  /** The day's lunch and breakfast dishes, each for its own number of portions. */
  mealItems?: { recipe: ShoppingRecipe; portions: number; meal: Meal }[];
  /** Everyone's usual breakfast items that day, each amount for one person, with whose it is. */
  usualBreakfast?: (ShoppingRecipe["lines"][number] & { who?: string })[];
};

export type ShoppingLine = {
  /** Stable across polls and days picked: ticks are stored by it. */
  key: string;
  ingredient: ShoppingIngredient;
  /** Null for lines like "salt, to taste". */
  amount: number | null;
  unit: Unit | null;
  packs: number | null;
  leftover: string | null;
  /** The same leftover as an amount, for "125 g left over" on the list. */
  spare: { amount: number; unit: Unit } | null;
  /** "50 g carrots short": one pack less was enough, as it misses 5% or less. */
  short: string | null;
  /** True when a pack size would help: a weight or volume with no pack size yet. */
  needsPackSize: boolean;
  /** Where it comes from, by day then meal: "Mon · Dinner · Chili (+2 for Tuesday's lunch)", "Tue · Lunch · Cod mash for Runi Lee". */
  meals: string[];
};
export type ShoppingSection = { section: ShopSection; lines: ShoppingLine[] };

/** The list as the screen shows it, with ticks and the kitchen's extra items for that week. */
export type ShoppingItem = ShoppingLine & { ticked: boolean };
export type ShoppingExtra = { key: string; id: string; name: string; ticked: boolean };
export type ShoppingView = {
  monday: string;
  days: string[];
  sections: { section: ShopSection; lines: ShoppingItem[] }[];
  extras: ShoppingExtra[];
  /** How many ticked items "Clear ticked" hid this week. */
  cleared: number;
};

/** A child recipe day is one serving of that recipe, as written for the child. Only "Same as dinner" counts as half. */
export const childPortion = 1;

type Measure = Kind | "none";
const measureOf = (amount: number | null, unit: Unit | null): Measure => {
  if (amount === null || unit === null) return "none";
  return kindOf(unit);
};
/**
 * A line as the shop sells it: pieces of a thing sold by weight become grams, and grams of a thing sold by the piece become pieces.
 * Needs the piece weight; without it the line stays as written.
 */
function asSold(amount: number | null, unit: Unit | null, ingredient: ShoppingIngredient): { amount: number | null; unit: Unit | null } {
  const { pieceGrams, packUnit } = ingredient;
  if (amount === null || unit === null || !pieceGrams || packUnit === null) return { amount, unit };
  const [line, pack] = [kindOf(unit), kindOf(packUnit)];
  if (line === "pcs" && pack === "mass") return { amount: amount * pieceGrams, unit: "g" };
  if (line === "mass" && pack === "pcs") return { amount: convert(amount, unit, "g") / pieceGrams, unit: "pcs" };
  return { amount, unit };
}

const baseUnit: Record<Exclude<Measure, "none">, Unit> = { mass: "g", volume: "ml", pcs: "pcs", bag: "bag" };

/** Default days: today through Sunday of today's week. */
export const restOfWeek = (today: string) => {
  const sunday = addDays(mondayOf(today), 6);
  const days: string[] = [];
  for (let day = today; day <= sunday; day = addDays(day, 1)) days.push(day);
  return days;
};

// One formatter for all calls: building it each time is slow, and Create week builds the list for every day it fills.
const shortDayFormats: Record<Language, Intl.DateTimeFormat> = {
  en: new Intl.DateTimeFormat(localeOf("en"), { weekday: "short", timeZone: "UTC" }),
  da: new Intl.DateTimeFormat(localeOf("da"), { weekday: "short", timeZone: "UTC" }),
};
// Formatting is slow even with one formatter, and Reduce waste builds the list for each dish and day it tries.
const shortDays = new Map<string, string>();
const longDayFormats: Record<Language, Intl.DateTimeFormat> = {
  en: new Intl.DateTimeFormat(localeOf("en"), { weekday: "long", timeZone: "UTC" }),
  da: new Intl.DateTimeFormat(localeOf("da"), { weekday: "long", timeZone: "UTC" }),
};
const shortDay = (date: string, language: Language, formats = shortDayFormats) => {
  const key = `${formats === shortDayFormats ? "short" : "long"}:${language}:${date}`;
  let label = shortDays.get(key);
  if (label === undefined) shortDays.set(key, (label = formats[language].format(new Date(`${date}T00:00:00Z`))));
  return label;
};

/** 1400 g reads as 1.4 kg, 0.6 kg as 600 g. Pieces stay as they are. */
function tidy(amount: number, unit: Unit): { amount: number; unit: Unit } {
  const kind = kindOf(unit);
  if (kind !== "mass" && kind !== "volume") return { amount, unit };
  const [small, big] = kind === "mass" ? (["g", "kg"] as const) : (["ml", "l"] as const);
  const inSmall = convert(amount, unit, small);
  return inSmall >= 1000 ? { amount: Number((inSmall / 1000).toFixed(3)), unit: big } : { amount: Number(inSmall.toFixed(1)), unit: small };
}

/** "2 eggs", "3 tomatoes". Danish names are kept as written. */
const plural = (name: string, amount: number, language: Language) => {
  if (language !== "en" || amount <= 1 || /s$/i.test(name)) return name;
  if (/^(tomato|potato)$/i.test(name) || /(ch|sh|x)$/i.test(name)) return `${name}es`;
  if (/[^aeiou]y$/i.test(name)) return `${name.slice(0, -1)}ies`;
  return `${name}s`;
};
const show = (amount: number, unit: Unit, name: string, language: Language) =>
  unit === "pcs" ? `${formatAmount(amount)} ${plural(name, amount, language)}` : `${formatAmount(amount, unit)} ${translate(language, unit)} ${name}`;

type Part = { amount: number; unit: Unit };
/** A source label with its place in the day: date, then breakfast, lunch, dinner. */
type Source = { label: string; order: string };
type Group = { ingredient: ShoppingIngredient; measure: Measure; parts: Part[]; meals: Source[] };
const mealOrder: Meal[] = ["breakfast", "lunch", "dinner"];
const mealName = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner" } as const;
const addSource = (meals: Source[], source: Source) => {
  if (!meals.some((meal) => meal.label === source.label)) meals.push(source);
};
const sortedLabels = (meals: Source[]) => [...meals].sort((a, b) => a.order.localeCompare(b.order)).map((meal) => meal.label);

/** The total of one ingredient in one measure, rounded up once after adding. */
function total(measure: Exclude<Measure, "none">, parts: Part[]): { amount: number; unit: Unit } {
  const units = new Set(parts.map((part) => part.unit));
  const [only] = units;
  if (units.size === 1 && only !== "g" && only !== "ml") {
    return { amount: roundUp(parts.reduce((sum, part) => sum + part.amount, 0), only!), unit: only! };
  }
  const base = baseUnit[measure];
  const sum = parts.reduce((all, part) => all + convert(part.amount, part.unit, base), 0);
  const rounded = roundUp(sum, base);
  return isMeasured(measure) ? tidy(rounded, base) : { amount: rounded, unit: base };
}

function packsFor(amount: number, unit: Unit, ingredient: ShoppingIngredient, language: Language) {
  const { packAmount, packUnit } = ingredient;
  const none = { packs: null, leftover: null, spare: null, short: null };
  if (packAmount === null || packUnit === null) return none;
  if (kindOf(unit) !== kindOf(packUnit)) return none;
  const needed = convert(amount, unit, packUnit);
  const packs = Math.max(1, Math.ceil(needed / packAmount - 1e-9));
  const spare = packs * packAmount - needed;
  const name = ingredient.name.toLowerCase();
  if (spare <= packAmount * 1e-6) return { packs, leftover: null, spare: null, short: null };
  // Missing 5% or less is not worth a whole extra pack.
  const missing = needed - (packs - 1) * packAmount;
  if (packs > 1 && missing <= 0.05 * needed + 1e-9) {
    const gap = tidy(missing, packUnit);
    return { packs: packs - 1, leftover: null, spare: null, short: translate(language, "{amount} short", { amount: show(gap.amount, gap.unit, name, language) }) };
  }
  const left = tidy(spare, packUnit);
  return { packs, leftover: translate(language, "{amount} left", { amount: show(left.amount, left.unit, name, language) }), spare: left, short: null };
}

/**
 * Scales each planned meal to its day's eaters, adds the same ingredient across meals (within one kind of unit),
 * rounds up once, then rounds up to whole packs. Always-at-home items are left out.
 */
export function buildShoppingList(days: ShoppingDay[], language: Language = "en"): ShoppingSection[] {
  const groups = new Map<string, Group>();
  const add = (recipe: ShoppingRecipe, eaters: number, meal: Source) => {
    for (const written of recipe.lines) {
      if (written.ingredient.alwaysAtHome) continue;
      const line = { ...written, ...asSold(written.amount, written.unit, written.ingredient) };
      const measure = measureOf(line.amount, line.unit);
      const key = `${line.ingredient.id}:${measure}`;
      let group = groups.get(key);
      if (!group) groups.set(key, (group = { ingredient: line.ingredient, measure, parts: [], meals: [] }));
      if (measure !== "none") group.parts.push({ amount: (line.amount! * eaters) / recipe.feeds, unit: line.unit! });
      addSource(group.meals, meal);
    }
  };
  for (const day of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    const label = shortDay(day.date, language);
    const source = (meal: Meal, text: string): Source => ({
      label: `${label} · ${translate(language, mealName[meal])} · ${text}`,
      order: `${day.date}:${mealOrder.indexOf(meal)}`,
    });
    const eaters = day.people + day.sameAsDinner * sameAsDinnerPortion;
    const leftovers = (day.leftovers ?? []).filter((leftover) => leftover.portions > 0);
    const extra = leftovers.map((leftover) =>
      translate(language, "+{n} for {day}'s {meal}", { n: formatAmount(leftover.portions), day: shortDay(addDays(day.date, 1), language, longDayFormats), meal: translate(language, mealName[leftover.meal]).toLowerCase() }),
    );
    const extraPortions = leftovers.reduce((sum, leftover) => sum + leftover.portions, 0);
    if (day.dinner) add(day.dinner, eaters + extraPortions, source("dinner", extra.length ? `${day.dinner.title} (${extra.join(", ")})` : day.dinner.title));
    for (const side of day.sides ?? []) add(side, eaters, source("dinner", side.title));
    for (const item of day.mealItems ?? []) add(item.recipe, item.portions, source(item.meal, item.recipe.title));
    // One source per item, naming just the people whose usual has it.
    for (const line of day.usualBreakfast ?? []) {
      const who = [...new Set((day.usualBreakfast ?? []).filter((other) => other.ingredient.id === line.ingredient.id && other.who).map((other) => other.who!))];
      const usual = translate(language, "Usual");
      add({ title: "", feeds: 1, lines: [line] }, 1, source("breakfast", who.length ? `${usual} (${who.join(", ")})` : usual));
    }
    for (const meal of day.childMeals) add(meal.recipe, childPortion, source(meal.meal ?? "dinner", translate(language, "{title} for {name}", { title: meal.recipe.title, name: meal.childName })));
  }

  const lines: ShoppingLine[] = [];
  for (const [key, group] of groups) {
    const { ingredient, measure } = group;
    if (measure === "none") {
      // "Salt, to taste" next to "5 ml salt" is the same thing to buy.
      const measured = ["mass", "volume", "pcs", "bag"].map((other) => groups.get(`${ingredient.id}:${other}`)).find(Boolean);
      if (measured) {
        for (const meal of group.meals) addSource(measured.meals, meal);
        continue;
      }
      lines.push({ key, ingredient, amount: null, unit: null, packs: null, leftover: null, spare: null, short: null, needsPackSize: false, meals: sortedLabels(group.meals) });
      continue;
    }
  }
  // Second pass, so sources merged in from "to taste" lines above are counted.
  for (const [key, group] of groups) {
    const { ingredient, measure } = group;
    if (measure === "none") continue;
    const { amount, unit } = total(measure, group.parts);
    // Pieces and bags are bought as counted ("3 onions"), so only weights and volumes ask for a pack size.
    lines.push({ key, ingredient, amount, unit, ...packsFor(amount, unit, ingredient, language), needsPackSize: ingredient.packAmount === null && isMeasured(measure), meals: sortedLabels(group.meals) });
  }

  return shopSections
    .map((section) => ({
      section,
      lines: lines.filter((line) => line.ingredient.shopSection === section).sort((a, b) => a.ingredient.name.localeCompare(b.ingredient.name) || a.key.localeCompare(b.key)),
    }))
    .filter((section) => section.lines.length > 0);
}
