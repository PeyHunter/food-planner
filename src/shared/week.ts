import type { RecipeSummary } from "./recipes.ts";
import type { RuleStatus } from "./rules.ts";
import type { Suggestion } from "./rule-swaps.ts";

/** sameAsDinnerByDefault: a day with nothing planned for the child reads as "Same as dinner". */
export type Child = { id: string; name: string; birthday: string | null; sameAsDinnerByDefault: boolean };
/** A dinner with no recipe: visiting others, takeout, or something else. Nothing goes on the shopping list. */
export const awayKinds = ["out", "takeout", "other"] as const;
export type AwayKind = (typeof awayKinds)[number];
export type Away = { kind: AwayKind; note: string };
/** A lunch or breakfast can also be skipped: nothing that day, nothing to buy. */
export const mealAwayKinds = [...awayKinds, "skip"] as const;
export type MealAwayKind = (typeof mealAwayKinds)[number];
export type ChildDayKind = "empty" | "same-as-dinner" | "recipe";
export type ChildMealView = { kind: ChildDayKind; recipe: RecipeSummary | null; fromFreezer: boolean };
/** The child's dinner; lunch and breakfast are there only when the kitchen plans that meal. */
export type ChildDay = ChildMealView & { childId: string; lunch?: ChildMealView; breakfast?: ChildMealView };
/** The meals besides dinner that a kitchen can turn on. */
export const smallMeals = ["lunch", "breakfast"] as const;
export type SmallMealName = (typeof smallMeals)[number];
/** One dish of a lunch or breakfast. Null portions feed the meal's people. */
export type MealItem = { position: number; recipe: RecipeSummary; portions: number | null };
/**
 * A lunch or breakfast: dishes, leftovers from the dinner the night before, one portion from the freezer, or away.
 * planned: the meal has a row; a weekend lunch shows only once added, and Fill empty lunches skips planned ones.
 */
export type SmallMeal = {
  planned: boolean;
  people: number;
  items: MealItem[];
  /** This meal is leftovers, and the dinner the night before makes this many more portions. */
  leftoverPortions: number | null;
  fromFreezer: boolean;
  /** The dish taken from the freezer; null otherwise. */
  recipe: RecipeSummary | null;
  away: { kind: MealAwayKind; note: string } | null;
  /**
   * Breakfast only: how many people have a usual breakfast. They have it on a day whose breakfast has nothing of its
   * own (no dishes, leftovers, freezer portion or skip); anything of its own replaces every usual that day.
   */
  usual?: number;
  /** The dinner the night before when it can give leftovers (a planned recipe, not from the freezer); null otherwise. */
  lastNight: RecipeSummary | null;
};
export type WeekDay = {
  date: string;
  people: number;
  dinner: RecipeSummary | null;
  /** More dishes for the same dinner, like a salad. */
  sides: { position: number; recipe: RecipeSummary }[];
  /** Set when the dinner is out, takeout or something else; dinner is null then. */
  away: Away | null;
  /** The dinner is a portion from the freezer, so it adds nothing to the shopping list. */
  fromFreezer: boolean;
  /** Each child eating "Same as dinner, mashed" adds half a portion. */
  extraPortions: number;
  children: ChildDay[];
  /** Only when the kitchen plans lunch. */
  lunch?: SmallMeal;
  /** Only when the kitchen plans breakfast. */
  breakfast?: SmallMeal;
};
export type WeekRule = RuleStatus & { sentence: string };
export type WeekView = {
  monday: string;
  days: WeekDay[];
  children: Child[];
  /** Every category the kitchen hasn't hidden: built-in types first, then custom ones alphabetically. */
  categories: string[];
  /** Categories the kitchen hid. A rule on one of them gets a warning. */
  hiddenCategories: string[];
  rules: WeekRule[];
  suggestions: Suggestion[];
  /** Recipes meant for a child: those with an age range. */
  childRecipes: RecipeSummary[];
  /** Dishes with portions in the freezer, for planning a night "from the freezer". */
  freezer: FreezerItem[];
  /** Each child's own freezer, keyed by child id; only dishes with portions left. */
  childFreezer: Record<string, FreezerItem[]>;
};

export type FreezerItem = { recipe: RecipeSummary; count: number };

/** What Create week put in, so the phone can undo just that, and a short note on how the rules came out. */
export type CreatedWeek = { fills: { date: string; childId: string | null; recipeId: string; sameAsDinner?: true }[]; note: string };

/** A child's recipe: one with an age range. Only the child's own freezer and lists take these. */
export const isChildRecipe = (recipe: { ageFromMonths: number | null; ageToMonths: number | null }) => recipe.ageFromMonths !== null || recipe.ageToMonths !== null;
export const defaultPeople = 2;
export const maxPeople = 50;
export const maxSides = 4;
export const maxAwayNote = 60;
export const sameAsDinnerPortion = 0.5;
export const maxMealItems = 8;
/** Madder: one recipe feeds one person with two slices, so a slice is half a portion. */
export const slicesPerPortion = 2;

const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const utc = (date: string) => new Date(`${date}T00:00:00Z`);

export const isDate = (value: string) => isoDate.test(value) && !Number.isNaN(utc(value).getTime()) && utc(value).toISOString().startsWith(value);

export const addDays = (date: string, count: number) => {
  const next = utc(date);
  next.setUTCDate(next.getUTCDate() + count);
  return next.toISOString().slice(0, 10);
};

export const mondayOf = (date: string) => addDays(date, -((utc(date).getUTCDay() + 6) % 7));

export const weekDates = (monday: string) => Array.from({ length: 7 }, (_, index) => addDays(monday, index));

export const weekdayName = (date: string, locale = "en-GB") => utc(date).toLocaleDateString(locale, { weekday: "long", timeZone: "UTC" });
