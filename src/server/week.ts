import { and, asc, between, eq, gt, inArray, isNull, sql, TransactionRollbackError } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { monthsOld } from "../shared/child-age.ts";
import { translate } from "../shared/i18n.ts";
import type { Language } from "../shared/profile.ts";
import { createWeek, leftoverIngredients, type CreateWeekInput } from "../shared/create-week.ts";
import { reduceWaste, type ReduceWaste } from "../shared/reduce-waste.ts";
import { fillLunches } from "../shared/fill-lunch.ts";
import { mainTypes, sortCategories, type Meal, type ShopSection } from "../shared/recipes.ts";
import { isBabyOnly, suggestSwaps } from "../shared/rule-swaps.ts";
import { checkRules, ruleOps, ruleSentence, type ChildMeal, type PlanDay, type Rule, type RuleOp } from "../shared/rules.ts";
import {
  awayKinds,
  defaultPeople,
  isChildRecipe,
  isDate,
  maxAwayNote,
  maxPeople,
  maxSides,
  mondayOf,
  sameAsDinnerPortion,
  smallMeals,
  mealAwayKinds,
  weekDates,
  addDays,
  maxMealItems,
  slicesPerPortion,
  type AwayKind,
  type MealAwayKind,
  type Child,
  type ChildDayKind,
  type ChildMealView,
  type SmallMeal,
  type SmallMealName,
  type WeekDay,
  type CreatedWeek,
  type FreezerItem,
  type WeekView,
} from "../shared/week.ts";
import type { Unit } from "../shared/units.ts";
import type { AppDependencies } from "./app.ts";
import { addChildPortions, takeChildPortion } from "./child-freezer.ts";
import { addPortions, freezerCounts, takePortion, type Queries } from "./freezer.ts";
import { hiddenCategoryList, kitchenMember, recipeSummaries, type MemberEnv } from "./recipes.ts";
import { childFreezerPortions, childMeals, children, ingredients, planItems, planMeals, recipeLines, recipeTypes, recipes, rules } from "./schema.ts";
import { sameGroceryAs } from "./same-grocery.ts";
import { usualCount, usualRows } from "./usual-breakfast.ts";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const childKinds: ChildDayKind[] = ["empty", "same-as-dinner", "recipe"];
// Rules, Create week and Reduce waste plan dinner only; lunch and breakfast have their own routes below.
const dinnerMeal: Meal = "dinner";

type Body = Record<string, unknown>;
/** dishes: a dish is being added, so leftovers, the freezer and away make way. */
type MealChange = { people?: number; leftoverPortions?: number | null; freezerRecipeId?: string | null; away?: { kind: MealAwayKind; note: string } | null; dishes?: true };
type DinnerChange = { dinnerRecipeId?: string | null; people?: number; fromFreezer?: boolean; awayKind?: AwayKind | null; awayNote?: string };
const readBody = async (request: { json(): Promise<unknown> }): Promise<Body> => {
  const body = await request.json().catch(() => undefined);
  return body && typeof body === "object" ? (body as Body) : {};
};

export function createWeekRoutes({ database, now }: AppDependencies) {
  const { db } = database;
  const routes = new Hono<MemberEnv>();
  const member = kitchenMember({ database, now });
  const serverToday = () => now().toISOString().slice(0, 10);
  const todayFrom = (value: unknown) => (typeof value === "string" && isDate(value) ? value : serverToday());

  async function ownRecipeId(kitchenId: string, id: unknown) {
    if (typeof id !== "string" || !uuidPattern.test(id)) return undefined;
    const [row] = await db
      .select({ id: recipes.id })
      .from(recipes)
      .where(and(eq(recipes.id, id), eq(recipes.kitchenId, kitchenId)));
    return row?.id;
  }

  async function ownChildId(kitchenId: string, id: unknown) {
    if (typeof id !== "string" || !uuidPattern.test(id)) return undefined;
    const [row] = await db
      .select({ id: children.id })
      .from(children)
      .where(and(eq(children.id, id), eq(children.kitchenId, kitchenId)));
    return row?.id;
  }

  /** The week's plan and everything the rules and the planner need, before it becomes a WeekView. */
  async function loadPlan(kitchenId: string, monday: string, mealsOn: readonly Meal[] = [dinnerMeal]) {
    const dates = weekDates(monday);
    const sunday = dates[6]!;
    const small = smallMeals.filter((meal) => mealsOn.includes(meal));
    const [kids, recipeRows, dayRows, ruleRows, freezerRows, sideRows, categoryRows] = await Promise.all([
      db
        .select({ id: children.id, name: children.name, birthday: children.birthday, sameAsDinnerByDefault: children.sameAsDinnerByDefault })
        .from(children)
        .where(eq(children.kitchenId, kitchenId))
        .orderBy(asc(children.createdAt), asc(children.id)),
      db
        .select({ id: recipes.id, title: recipes.title, feeds: recipes.feeds, ageFrom: recipes.ageFromMonths, ageTo: recipes.ageToMonths })
        .from(recipes)
        .where(eq(recipes.kitchenId, kitchenId)),
      db
        .select()
        .from(planMeals)
        // From the Sunday before: Monday's lunch can be its leftovers.
        .where(and(eq(planMeals.kitchenId, kitchenId), inArray(planMeals.meal, [dinnerMeal, ...small]), between(planMeals.date, addDays(monday, -1), sunday))),
      db
        .select({ id: rules.id, childId: rules.childId, op: rules.op, n: rules.n, what: rules.what, createdAt: rules.createdAt })
        .from(rules)
        .where(eq(rules.kitchenId, kitchenId)),
      freezerCounts(db, kitchenId),
      db
        .select()
        .from(planItems)
        .where(and(eq(planItems.kitchenId, kitchenId), inArray(planItems.meal, [dinnerMeal, ...small]), between(planItems.date, monday, sunday)))
        .orderBy(asc(planItems.date), asc(planItems.position)),
      db
        .select({ type: recipeTypes.type })
        .from(recipeTypes)
        .innerJoin(recipes, eq(recipes.id, recipeTypes.recipeId))
        .where(eq(recipes.kitchenId, kitchenId)),
    ]);
    const categories = sortCategories([...mainTypes, ...categoryRows.map((row) => row.type)]);
    const childRows = kids.length
      ? await db
          .select()
          .from(childMeals)
          .where(
            and(
              inArray(
                childMeals.childId,
                kids.map((kid) => kid.id),
              ),
              inArray(childMeals.meal, [dinnerMeal, ...small]),
              between(childMeals.date, monday, sunday),
            ),
          )
      : [];
    const childFreezerRows = kids.length
      ? await db
          .select({ childId: childFreezerPortions.childId, recipeId: childFreezerPortions.recipeId, count: childFreezerPortions.count })
          .from(childFreezerPortions)
          .where(
            and(
              inArray(
                childFreezerPortions.childId,
                kids.map((kid) => kid.id),
              ),
              gt(childFreezerPortions.count, 0),
            ),
          )
      : [];
    const summaries = await recipeSummaries(
      database,
      recipeRows.map(({ id, title, feeds }) => ({ id, title, feeds })),
    );
    const byId = new Map(summaries.map((summary) => [summary.id, summary]));
    const usualPeople = small.includes("breakfast") ? usualCount(await usualRows(database, kitchenId)) : 0;
    const forChildren = new Set(recipeRows.filter((row) => row.ageFrom !== null || row.ageTo !== null).map((row) => row.id));
    const babyOnly = new Set(recipeRows.filter((row) => isBabyOnly(row.ageTo)).map((row) => row.id));

    const rowOf = (date: string, meal: Meal) => dayRows.find((day) => day.date === date && day.meal === meal);
    const childMealOf = (childId: string, date: string, meal: SmallMealName): ChildMealView => {
      const childRow = childRows.find((day) => day.childId === childId && day.date === date && day.meal === meal);
      const recipe = (childRow?.recipeId && byId.get(childRow.recipeId)) || null;
      const kind: ChildDayKind = childRow?.kind === "same-as-dinner" ? "same-as-dinner" : recipe ? "recipe" : "empty";
      return { kind, recipe, fromFreezer: kind === "recipe" && childRow?.fromFreezer === true };
    };
    const smallMealOf = (date: string, meal: SmallMealName): SmallMeal => {
      const row = rowOf(date, meal);
      const before = rowOf(addDays(date, -1), dinnerMeal);
      const recipe = (row?.fromFreezer && row.recipeId && byId.get(row.recipeId)) || null;
      return {
        planned: row !== undefined,
        people: row?.people ?? defaultPeople,
        items: sideRows
          .filter((item) => item.date === date && item.meal === meal)
          .flatMap((item) => {
            const dish = byId.get(item.recipeId);
            return dish ? [{ position: item.position, recipe: dish, portions: item.portions }] : [];
          }),
        leftoverPortions: row?.leftoverPortions ?? null,
        fromFreezer: recipe !== null,
        recipe,
        away: row?.awayKind && (mealAwayKinds as readonly string[]).includes(row.awayKind) ? { kind: row.awayKind as MealAwayKind, note: row.awayNote } : null,
        ...(meal === "breakfast" ? { usual: usualPeople } : {}),
        lastNight: (before?.recipeId && !before.fromFreezer && byId.get(before.recipeId)) || null,
      };
    };

    const days: WeekDay[] = dates.map((date) => {
      const row = rowOf(date, dinnerMeal);
      const dinner = (row?.recipeId && byId.get(row.recipeId)) || null;
      const meals = kids.map((kid) => {
        const childRow = childRows.find((day) => day.childId === kid.id && day.date === date && day.meal === dinnerMeal);
        const recipe = (childRow?.recipeId && byId.get(childRow.recipeId)) || null;
        const byDefault = !childRow && kid.sameAsDinnerByDefault && dinner !== null;
        const kind: ChildDayKind = childRow?.kind === "same-as-dinner" || byDefault ? "same-as-dinner" : recipe ? "recipe" : "empty";
        return {
          childId: kid.id,
          kind,
          recipe,
          fromFreezer: kind === "recipe" && childRow?.fromFreezer === true,
          ...Object.fromEntries(small.map((meal) => [meal, childMealOf(kid.id, date, meal)])),
        };
      });
      const away = !dinner && row?.awayKind && (awayKinds as readonly string[]).includes(row.awayKind) ? { kind: row.awayKind as AwayKind, note: row.awayNote } : null;
      return {
        date,
        people: row?.people ?? defaultPeople,
        dinner,
        // Side dishes belong to a dinner; left over from a dinner that went away (its recipe deleted), they don't count.
        sides: (dinner ? sideRows.filter((side) => side.date === date && side.meal === dinnerMeal) : []).flatMap((side) => {
          const recipe = byId.get(side.recipeId);
          return recipe ? [{ position: side.position, recipe }] : [];
        }),
        away,
        fromFreezer: dinner !== null && row!.fromFreezer,
        extraPortions: meals.filter((meal) => meal.kind === "same-as-dinner").length * sameAsDinnerPortion,
        children: meals,
        ...Object.fromEntries(small.map((meal) => [meal, smallMealOf(date, meal)])),
      };
    });

    // A child who eats the dinner by default, on a day with no dinner and nothing set for them, is left out of the plan,
    // so Create week knows the dinner it adds is their meal too.
    const followsLater = (childId: string, date: string) =>
      kids.find((kid) => kid.id === childId)!.sameAsDinnerByDefault && !childRows.some((row) => row.childId === childId && row.date === date && row.meal === dinnerMeal);
    const plan: PlanDay[] = days.map((day) => ({
      date: day.date,
      dinner: day.dinner,
      away: day.away !== null,
      children: Object.fromEntries(
        day.children.filter((meal) => !(meal.kind === "empty" && followsLater(meal.childId, day.date))).map((meal): [string, ChildMeal] => [meal.childId, meal.kind === "recipe" ? { kind: "recipe", dish: meal.recipe! } : { kind: meal.kind as "empty" | "same-as-dinner" }]),
      ),
    }));
    const ordered: Rule[] = ruleRows
      .filter((rule) => rule.childId === null || kids.some((kid) => kid.id === rule.childId))
      .sort(
        (a, b) =>
          Number(a.childId !== null) - Number(b.childId !== null) ||
          kids.findIndex((kid) => kid.id === a.childId) - kids.findIndex((kid) => kid.id === b.childId) ||
          a.createdAt.getTime() - b.createdAt.getTime() ||
          a.what.localeCompare(b.what),
      )
      .map(({ id, childId, op, n, what }) => ({ id, childId, op: op as RuleOp, n, what }));
    const childNames = Object.fromEntries(kids.map((kid) => [kid.id, kid.name]));
    // A child's recipe waits in that child's freezer, so it is not offered from the kitchen's.
    const freezer = freezerRows
      .flatMap((row) => {
        const recipe = byId.get(row.recipeId);
        return recipe && !isChildRecipe(recipe) ? [{ recipe, count: row.count }] : [];
      })
      .sort((a, b) => a.recipe.title.localeCompare(b.recipe.title));
    const childFreezer: Record<string, FreezerItem[]> = {};
    for (const kid of kids)
      childFreezer[kid.id] = childFreezerRows
        .filter((row) => row.childId === kid.id)
        .flatMap((row) => {
          const recipe = byId.get(row.recipeId);
          return recipe ? [{ recipe, count: row.count }] : [];
        })
        .sort((a, b) => a.recipe.title.localeCompare(b.recipe.title));
    return { kids, recipeRows, summaries, forChildren, babyOnly, days, plan, ordered, childNames, freezer, childFreezer, categories };
  }

  async function loadWeek(kitchenId: string, monday: string, today: string, language: Language = "en", mealsOn: readonly Meal[] = [dinnerMeal]): Promise<WeekView> {
    const { kids, summaries, forChildren, babyOnly, days, plan, ordered, childNames, freezer, childFreezer, categories } = await loadPlan(kitchenId, monday, mealsOn);
    const statuses = checkRules(ordered, plan);
    const hiddenCategories = await hiddenCategoryList(database, kitchenId);

    return {
      monday,
      days,
      children: kids as Child[],
      categories: categories.filter((type) => !hiddenCategories.includes(type)),
      hiddenCategories,
      rules: statuses.map((status) => ({ ...status, sentence: ruleSentence(status, status.childId ? childNames[status.childId]! : translate(language, "Adults"), language) })),
      suggestions: suggestSwaps({
        rules: ordered,
        days: plan,
        recipes: summaries.map((summary) => ({ ...summary, forChildren: forChildren.has(summary.id), babyOnly: babyOnly.has(summary.id) })),
        childNames,
        today,
        language,
      }),
      childRecipes: summaries.filter((summary) => forChildren.has(summary.id)).sort((a, b) => a.title.localeCompare(b.title)),
      freezer,
      childFreezer,
    };
  }

  /**
   * A dinner from the freezer takes a portion out; changing or clearing it puts the portion back.
   * Returns false, changing nothing, when the freezer has none of that dish left.
   */
  async function setDinner(kitchenId: string, date: string, change: DinnerChange, by: string | null) {
    if (!("dinnerRecipeId" in change)) {
      await upsertMeal(db, kitchenId, date, change);
      return true;
    }
    const fromFreezer = change.dinnerRecipeId !== null && change.dinnerRecipeId !== undefined && change.fromFreezer === true;
    return db.transaction(async (tx) => {
      const [old] = await tx
        .select({ dinnerRecipeId: planMeals.recipeId, fromFreezer: planMeals.fromFreezer })
        .from(planMeals)
        .where(and(eq(planMeals.kitchenId, kitchenId), eq(planMeals.date, date), eq(planMeals.meal, dinnerMeal)))
        .for("update");
      const unchanged = old?.fromFreezer && fromFreezer && old.dinnerRecipeId === change.dinnerRecipeId;
      if (!unchanged) {
        if (old?.fromFreezer && old.dinnerRecipeId) await addPortions(tx, kitchenId, old.dinnerRecipeId, 1, by);
        if (fromFreezer && !(await takePortion(tx, kitchenId, change.dinnerRecipeId!, by))) {
          tx.rollback();
        }
      }
      const away = change.dinnerRecipeId === null && change.awayKind ? { awayKind: change.awayKind, awayNote: change.awayNote ?? "" } : { awayKind: null, awayNote: "" };
      await upsertMeal(tx, kitchenId, date, { ...change, fromFreezer, ...away });
      // No dinner, or a dinner out, has no side dishes either; and a day that had no dinner starts its new one without old ones.
      if (change.dinnerRecipeId === null || !old?.dinnerRecipeId) await deleteItems(tx, kitchenId, date);
      return true;
    }).catch((error: unknown) => {
      if (error instanceof TransactionRollbackError) return false;
      throw error;
    });
  }

  async function upsertMeal(queries: Queries, kitchenId: string, date: string, change: DinnerChange, meal: Meal = dinnerMeal) {
    const { dinnerRecipeId, ...rest } = change;
    const set = dinnerRecipeId === undefined ? rest : { ...rest, recipeId: dinnerRecipeId };
    await queries
      .insert(planMeals)
      .values({
        kitchenId,
        date,
        meal,
        people: change.people ?? defaultPeople,
        recipeId: dinnerRecipeId ?? null,
        fromFreezer: change.fromFreezer ?? false,
        awayKind: change.awayKind ?? null,
        awayNote: change.awayNote ?? "",
      })
      .onConflictDoUpdate({ target: [planMeals.kitchenId, planMeals.date, planMeals.meal], set });
  }

  async function deleteItems(queries: Queries, kitchenId: string, date: string, meal: Meal = dinnerMeal) {
    await queries.delete(planItems).where(and(eq(planItems.kitchenId, kitchenId), eq(planItems.date, date), eq(planItems.meal, meal)));
  }

  /**
   * A meal from her freezer takes a portion out; changing or clearing it puts the portion back.
   * Returns false, changing nothing, when her freezer has none of that dish left.
   */
  async function setChildDay(childId: string, date: string, kind: ChildDayKind, recipeId: string | null, fromFreezer: boolean, by: string | null, meal: Meal = dinnerMeal) {
    const frozen = kind === "recipe" && recipeId !== null && fromFreezer;
    return db
      .transaction(async (tx) => {
        const [old] = await tx
          .select({ recipeId: childMeals.recipeId, fromFreezer: childMeals.fromFreezer })
          .from(childMeals)
          .where(and(eq(childMeals.childId, childId), eq(childMeals.date, date), eq(childMeals.meal, meal)))
          .for("update");
        const unchanged = old?.fromFreezer === true && frozen && old.recipeId === recipeId;
        if (!unchanged) {
          if (old?.fromFreezer && old.recipeId) await addChildPortions(tx, childId, old.recipeId, 1, by);
          if (frozen && !(await takeChildPortion(tx, childId, recipeId!, by))) {
            tx.rollback();
          }
        }
        const [kid] = await tx.select({ byDefault: children.sameAsDinnerByDefault }).from(children).where(eq(children.id, childId));
        // A child who eats the dinner by default needs a row saying "nothing" on that day.
        if (kind === "empty" && !(meal === dinnerMeal && kid?.byDefault)) {
          await tx.delete(childMeals).where(and(eq(childMeals.childId, childId), eq(childMeals.date, date), eq(childMeals.meal, meal)));
        } else {
          await tx
            .insert(childMeals)
            .values({ childId, date, meal, kind, recipeId, fromFreezer: frozen })
            .onConflictDoUpdate({ target: [childMeals.childId, childMeals.date, childMeals.meal], set: { kind, recipeId, fromFreezer: frozen } });
        }
        return true;
      })
      .catch((error: unknown) => {
        if (error instanceof TransactionRollbackError) return false;
        throw error;
      });
  }

  routes.get("/api/plan/weeks/:monday", member, async (c) => {
    const monday = c.req.param("monday");
    if (!isDate(monday) || mondayOf(monday) !== monday) return c.json({ error: "A week starts on a Monday (YYYY-MM-DD)." }, 400);
    const { kitchenId, language, meals } = c.get("member");
    return c.json(await loadWeek(kitchenId, monday, todayFrom(c.req.query("today")), language, meals));
  });

  routes.put("/api/plan/days/:date", member, async (c) => {
    const date = c.req.param("date");
    if (!isDate(date)) return c.json({ error: "Pick a date." }, 400);
    const { kitchenId } = c.get("member");
    const body = await readBody(c.req);
    const change: DinnerChange = {};
    if ("dinnerRecipeId" in body) {
      if (body.dinnerRecipeId === null) change.dinnerRecipeId = null;
      else {
        const id = await ownRecipeId(kitchenId, body.dinnerRecipeId);
        if (!id) return c.json({ error: "No such recipe." }, 404);
        change.dinnerRecipeId = id;
        change.fromFreezer = body.fromFreezer === true;
      }
    }
    if ("away" in body && body.away !== null) {
      const away = (body.away ?? {}) as Body;
      if (!(awayKinds as readonly string[]).includes(away.kind as string)) return c.json({ error: "Pick out, takeout or something else." }, 400);
      const note = typeof away.note === "string" ? away.note.trim() : "";
      if (note.length > maxAwayNote) return c.json({ error: "Keep the note short." }, 400);
      change.dinnerRecipeId = null;
      change.awayKind = away.kind as AwayKind;
      change.awayNote = note;
    }
    if ("people" in body) {
      const people = body.people;
      if (!Number.isInteger(people) || (people as number) < 1 || (people as number) > maxPeople) return c.json({ error: `People must be a whole number from 1 to ${maxPeople}.` }, 400);
      change.people = people as number;
    }
    if (!Object.keys(change).length) return c.json({ error: "Send a dinner or a people count." }, 400);
    if (!(await setDinner(kitchenId, date, change, c.get("member").userId))) return c.json({ error: "None of that dish is left in the freezer." }, 409);
    return c.body(null, 204);
  });

  // Another dish for the same dinner, like a salad. It goes on the shopping list for the day's people.
  routes.post("/api/plan/days/:date/sides", member, async (c) => {
    const date = c.req.param("date");
    if (!isDate(date)) return c.json({ error: "Pick a date." }, 400);
    const { kitchenId } = c.get("member");
    const recipeId = await ownRecipeId(kitchenId, (await readBody(c.req)).recipeId);
    if (!recipeId) return c.json({ error: "No such recipe." }, 404);
    const [day] = await db
      .select({ dinner: planMeals.recipeId })
      .from(planMeals)
      .where(and(eq(planMeals.kitchenId, kitchenId), eq(planMeals.date, date), eq(planMeals.meal, dinnerMeal)));
    if (!day?.dinner) return c.json({ error: "Pick a dinner first." }, 409);
    const sides = await db
      .select({ position: planItems.position })
      .from(planItems)
      .where(and(eq(planItems.kitchenId, kitchenId), eq(planItems.date, date), eq(planItems.meal, dinnerMeal)));
    if (sides.length >= maxSides) return c.json({ error: `A dinner can have at most ${maxSides} extra dishes.` }, 409);
    const position = Math.max(-1, ...sides.map((side) => side.position)) + 1;
    await db.insert(planItems).values({ kitchenId, date, meal: dinnerMeal, position, recipeId }).onConflictDoNothing();
    return c.body(null, 204);
  });

  routes.delete("/api/plan/days/:date/sides/:position", member, async (c) => {
    const date = c.req.param("date");
    const position = Number(c.req.param("position"));
    if (!isDate(date) || !Number.isInteger(position)) return c.json({ error: "No such dish." }, 404);
    await db
      .delete(planItems)
      .where(and(eq(planItems.kitchenId, c.get("member").kitchenId), eq(planItems.date, date), eq(planItems.meal, dinnerMeal), eq(planItems.position, position)));
    return c.body(null, 204);
  });

  const putChildMeal = (meal: Meal | null) => async (c: Context<MemberEnv>) => {
    const date = c.req.param("date") ?? "";
    if (!isDate(date)) return c.json({ error: "Pick a date." }, 400);
    const asked = meal ?? mealOff(c);
    if (typeof asked !== "string") return c.json(asked, 400);
    const { kitchenId } = c.get("member");
    const childId = await ownChildId(kitchenId, c.req.param("childId"));
    if (!childId) return c.json({ error: "No such child." }, 404);
    const body = await readBody(c.req);
    const kind = body.kind as ChildDayKind;
    if (!childKinds.includes(kind)) return c.json({ error: "Pick a recipe, same as dinner, or nothing." }, 400);
    let recipeId: string | null = null;
    if (kind === "recipe") {
      recipeId = (await ownRecipeId(kitchenId, body.recipeId)) ?? null;
      if (!recipeId) return c.json({ error: "No such recipe." }, 404);
    }
    const fromFreezer = kind === "recipe" && body.fromFreezer === true;
    if (!(await setChildDay(childId, date, kind, recipeId, fromFreezer, c.get("member").userId, asked))) return c.json({ error: "None of that dish is left in her freezer." }, 409);
    return c.body(null, 204);
  };
  routes.put("/api/plan/days/:date/children/:childId", member, putChildMeal(dinnerMeal));

  /** The lunch or breakfast in the path, or an error when it is neither, or the kitchen doesn't plan it. */
  function mealOff(c: Context<MemberEnv>): SmallMealName | { error: string } {
    const meal = c.req.param("meal");
    if (!(smallMeals as readonly (string | undefined)[]).includes(meal)) return { error: "Pick lunch or breakfast." };
    if (!c.get("member").meals.includes(meal as Meal)) return { error: `${meal === "lunch" ? "Lunch" : "Breakfast"} is off in this kitchen. Turn it on under Meals on your profile.` };
    return meal as SmallMealName;
  }

  /**
   * Changes a lunch or breakfast in one go: leftovers, the freezer, away and dishes rule each other out.
   * A portion from the freezer goes back when the meal stops being it. `then` runs in the same transaction.
   * Returns false, changing nothing, when the freezer has none of that dish left.
   */
  async function changeMeal(kitchenId: string, date: string, meal: SmallMealName, change: MealChange, by: string | null, then?: (tx: Queries) => Promise<void>) {
    return db
      .transaction(async (tx) => {
        const [old] = await tx
          .select({ recipeId: planMeals.recipeId, fromFreezer: planMeals.fromFreezer })
          .from(planMeals)
          .where(and(eq(planMeals.kitchenId, kitchenId), eq(planMeals.date, date), eq(planMeals.meal, meal)))
          .for("update");
        const oldFrozen = old?.fromFreezer && old.recipeId ? old.recipeId : null;
        const replaces = change.leftoverPortions != null || change.away != null || change.dishes === true;
        const frozen = "freezerRecipeId" in change ? (change.freezerRecipeId ?? null) : replaces ? null : oldFrozen;
        if (frozen !== oldFrozen) {
          if (oldFrozen) await addPortions(tx, kitchenId, oldFrozen, 1, by);
          if (frozen && !(await takePortion(tx, kitchenId, frozen, by))) tx.rollback();
        }
        const set: Partial<typeof planMeals.$inferInsert> = {};
        if (change.people !== undefined) set.people = change.people;
        if (frozen !== oldFrozen || replaces) Object.assign(set, { recipeId: frozen, fromFreezer: frozen !== null });
        if ("leftoverPortions" in change || frozen || replaces) set.leftoverPortions = change.leftoverPortions ?? null;
        if ("away" in change || frozen || replaces) Object.assign(set, { awayKind: change.away?.kind ?? null, awayNote: change.away?.note ?? "" });
        await tx
          .insert(planMeals)
          .values({ kitchenId, date, meal, people: defaultPeople, ...set })
          .onConflictDoUpdate({ target: [planMeals.kitchenId, planMeals.date, planMeals.meal], set: Object.keys(set).length ? set : { people: sql`${planMeals.people}` } });
        if (change.leftoverPortions != null || change.away != null || frozen) await deleteItems(tx, kitchenId, date, meal);
        await then?.(tx);
        return true;
      })
      .catch((error: unknown) => {
        if (error instanceof TransactionRollbackError) return false;
        throw error;
      });
  }

  /** Portions of a lunch dish: null feeds the meal's people; otherwise whole slices, half a portion each. */
  const readPortions = (value: unknown): number | null | undefined =>
    value === null || value === undefined ? null : typeof value === "number" && value > 0 && value <= maxPeople && Number.isInteger(value * slicesPerPortion) ? value : undefined;

  const readMealDate = (c: Context<MemberEnv>) => {
    const date = c.req.param("date") ?? "";
    if (!isDate(date)) return { error: "Pick a date." };
    const meal = mealOff(c);
    return typeof meal === "string" ? { date, meal } : meal;
  };

  routes.put("/api/plan/days/:date/meals/:meal", member, async (c) => {
    const at = readMealDate(c);
    if ("error" in at) return c.json(at, 400);
    const { date, meal } = at;
    const { kitchenId, userId } = c.get("member");
    const body = await readBody(c.req);
    const change: MealChange = {};
    if ("people" in body) {
      const people = body.people;
      if (!Number.isInteger(people) || (people as number) < 1 || (people as number) > maxPeople) return c.json({ error: `People must be a whole number from 1 to ${maxPeople}.` }, 400);
      change.people = people as number;
    }
    if ("leftoverPortions" in body) {
      const portions = body.leftoverPortions;
      if (portions !== null && (!Number.isInteger(portions) || (portions as number) < 1 || (portions as number) > maxPeople)) return c.json({ error: `Leftovers must be a whole number of portions from 1 to ${maxPeople}.` }, 400);
      change.leftoverPortions = portions as number | null;
    }
    if ("freezerRecipeId" in body) {
      if (body.freezerRecipeId === null) change.freezerRecipeId = null;
      else {
        const id = await ownRecipeId(kitchenId, body.freezerRecipeId);
        if (!id) return c.json({ error: "No such recipe." }, 404);
        change.freezerRecipeId = id;
      }
    }
    if ("away" in body) {
      if (body.away === null) change.away = null;
      else {
        const away = (body.away ?? {}) as Body;
        if (!(mealAwayKinds as readonly string[]).includes(away.kind as string)) return c.json({ error: "Pick out, takeout, something else or skip." }, 400);
        const note = typeof away.note === "string" ? away.note.trim() : "";
        if (note.length > maxAwayNote) return c.json({ error: "Keep the note short." }, 400);
        change.away = { kind: away.kind as MealAwayKind, note };
      }
    }
    if (!Object.keys(change).length) return c.json({ error: "Send people, leftovers, a dish from the freezer or away." }, 400);
    if ([change.leftoverPortions, change.freezerRecipeId, change.away].filter((value) => value != null).length > 1) return c.json({ error: "Pick one: leftovers, the freezer or away." }, 400);
    if (change.leftoverPortions != null) {
      const [dinner] = await db
        .select({ recipeId: planMeals.recipeId, fromFreezer: planMeals.fromFreezer })
        .from(planMeals)
        .where(and(eq(planMeals.kitchenId, kitchenId), eq(planMeals.date, addDays(date, -1)), eq(planMeals.meal, dinnerMeal)));
      if (!dinner?.recipeId || dinner.fromFreezer) return c.json({ error: "Last night has no cooked dinner to keep leftovers from." }, 409);
    }
    if (!(await changeMeal(kitchenId, date, meal, change, userId))) return c.json({ error: "None of that dish is left in the freezer." }, 409);
    return c.body(null, 204);
  });

  // Clears the meal: a weekend lunch goes away again, a portion from the freezer goes back.
  routes.delete("/api/plan/days/:date/meals/:meal", member, async (c) => {
    const at = readMealDate(c);
    if ("error" in at) return c.json(at, 400);
    const { kitchenId, userId } = c.get("member");
    await changeMeal(kitchenId, at.date, at.meal, { freezerRecipeId: null }, userId, async (tx) => {
      await deleteItems(tx, kitchenId, at.date, at.meal);
      await tx.delete(planMeals).where(and(eq(planMeals.kitchenId, kitchenId), eq(planMeals.date, at.date), eq(planMeals.meal, at.meal)));
    });
    return c.body(null, 204);
  });

  routes.post("/api/plan/days/:date/meals/:meal/items", member, async (c) => {
    const at = readMealDate(c);
    if ("error" in at) return c.json(at, 400);
    const { kitchenId, userId } = c.get("member");
    const body = await readBody(c.req);
    const recipeId = await ownRecipeId(kitchenId, body.recipeId);
    if (!recipeId) return c.json({ error: "No such recipe." }, 404);
    const portions = readPortions(body.portions);
    if (portions === undefined) return c.json({ error: `Portions must be whole slices, up to ${maxPeople}.` }, 400);
    let full = false;
    await changeMeal(kitchenId, at.date, at.meal, { dishes: true }, userId, async (tx) => {
      const items = await tx
        .select({ position: planItems.position })
        .from(planItems)
        .where(and(eq(planItems.kitchenId, kitchenId), eq(planItems.date, at.date), eq(planItems.meal, at.meal)));
      if ((full = items.length >= maxMealItems)) return;
      const position = Math.max(-1, ...items.map((item) => item.position)) + 1;
      await tx.insert(planItems).values({ kitchenId, date: at.date, meal: at.meal, position, recipeId, portions });
    });
    if (full) return c.json({ error: `A meal can have at most ${maxMealItems} dishes.` }, 409);
    return c.body(null, 204);
  });

  routes.put("/api/plan/days/:date/meals/:meal/items/:position", member, async (c) => {
    const at = readMealDate(c);
    if ("error" in at) return c.json(at, 400);
    const position = Number(c.req.param("position"));
    const portions = readPortions((await readBody(c.req)).portions);
    if (portions === undefined) return c.json({ error: `Portions must be whole slices, up to ${maxPeople}.` }, 400);
    const [row] = await db
      .update(planItems)
      .set({ portions })
      .where(and(eq(planItems.kitchenId, c.get("member").kitchenId), eq(planItems.date, at.date), eq(planItems.meal, at.meal), eq(planItems.position, Number.isInteger(position) ? position : -1)))
      .returning({ position: planItems.position });
    if (!row) return c.json({ error: "No such dish." }, 404);
    return c.body(null, 204);
  });

  routes.delete("/api/plan/days/:date/meals/:meal/items/:position", member, async (c) => {
    const at = readMealDate(c);
    if ("error" in at) return c.json(at, 400);
    const position = Number(c.req.param("position"));
    if (!Number.isInteger(position)) return c.json({ error: "No such dish." }, 404);
    await db
      .delete(planItems)
      .where(and(eq(planItems.kitchenId, c.get("member").kitchenId), eq(planItems.date, at.date), eq(planItems.meal, at.meal), eq(planItems.position, position)));
    return c.body(null, 204);
  });

  routes.put("/api/plan/days/:date/meals/:meal/children/:childId", member, putChildMeal(null));

  routes.post("/api/plan/suggestions/accept", member, async (c) => {
    const { kitchenId } = c.get("member");
    const body = await readBody(c.req);
    const id = typeof body.id === "string" ? body.id : "";
    const date = id.split(":")[1] ?? "";
    if (!isDate(date)) return c.json({ error: "No such suggestion." }, 404);
    const week = await loadWeek(kitchenId, mondayOf(date), todayFrom(body.today));
    const suggestion = week.suggestions.find((candidate) => candidate.id === id);
    if (!suggestion || suggestion.kind === "note") return c.json({ error: "That swap no longer fits the week. Have another look." }, 409);
    if (suggestion.kind === "same-as-dinner") await setChildDay(suggestion.childId!, suggestion.date, "same-as-dinner", null, false, c.get("member").userId);
    else if (suggestion.childId) await setChildDay(suggestion.childId, suggestion.date, "recipe", suggestion.recipeId, false, c.get("member").userId);
    else await setDinner(kitchenId, suggestion.date, { dinnerRecipeId: suggestion.recipeId }, c.get("member").userId);
    return c.body(null, 204);
  });

  const mondayError = { error: "A week starts on a Monday (YYYY-MM-DD)." };

  /** Everything Create week and Reduce waste need: the plan, the rules, and each recipe with its lines. */
  async function plannerInput(kitchenId: string, monday: string, today: string, language: Language = "en"): Promise<CreateWeekInput> {
    const lineQuery = db
      .select({
        recipeId: recipeLines.recipeId,
        amount: recipeLines.amount,
        unit: recipeLines.unit,
        ingredient: {
          id: ingredients.id,
          name: ingredients.name,
          shopSection: ingredients.shopSection,
          packAmount: ingredients.packAmount,
          packUnit: ingredients.packUnit,
          pieceGrams: ingredients.pieceGrams,
          alwaysAtHome: ingredients.alwaysAtHome,
        },
      })
      .from(recipeLines)
      .innerJoin(ingredients, eq(ingredients.id, recipeLines.ingredientId))
      .innerJoin(recipes, eq(recipes.id, recipeLines.recipeId))
      .where(eq(recipes.kitchenId, kitchenId))
      .orderBy(asc(recipeLines.recipeId), asc(recipeLines.position));
    const [{ kids, recipeRows, summaries, days, plan, ordered }, lineRows, aliases] = await Promise.all([loadPlan(kitchenId, monday), lineQuery, sameGroceryAs(database, kitchenId)]);
    const ranges = new Map(recipeRows.map((row) => [row.id, row]));
    const linesOf = Map.groupBy(lineRows, (line) => line.recipeId);
    return {
      rules: ordered,
      days: plan.map((day, index) => ({ ...day, people: days[index]!.people })),
      recipes: summaries.map((summary) => ({
        ...summary,
        ageFromMonths: ranges.get(summary.id)!.ageFrom,
        ageToMonths: ranges.get(summary.id)!.ageTo,
        lines: (linesOf.get(summary.id) ?? []).map(({ amount, unit, ingredient }) => ({
          amount,
          unit: unit as Unit | null,
          ingredient: aliases.get(ingredient.id) ?? { ...ingredient, shopSection: ingredient.shopSection as ShopSection, packUnit: ingredient.packUnit as Unit | null },
        })),
      })),
      children: kids.map((kid) => ({
        id: kid.id,
        name: kid.name,
        ageMonths: kid.birthday ? monthsOld(kid.birthday, today) : null,
        sameAsDinnerByDefault: kid.sameAsDinnerByDefault,
      })),
      today,
      language,
    };
  }

  // Fills the week's empty days and says which, so the phone can undo just those.
  routes.post("/api/plan/weeks/:monday/create", member, async (c) => {
    const monday = c.req.param("monday");
    if (!isDate(monday) || mondayOf(monday) !== monday) return c.json(mondayError, 400);
    const { kitchenId } = c.get("member");
    const today = todayFrom((await readBody(c.req)).today);
    const result = createWeek(await plannerInput(kitchenId, monday, today, c.get("member").language));
    await db.transaction(async (tx) => {
      for (const fill of result.fills) {
        // Only an empty day is filled, even if someone planned it a moment ago.
        if (fill.childId) {
          const row = fill.sameAsDinner ? { kind: "same-as-dinner", recipeId: null } : { kind: "recipe", recipeId: fill.recipeId };
          await tx
            .insert(childMeals)
            .values({ childId: fill.childId, date: fill.date, meal: dinnerMeal, ...row })
            .onConflictDoNothing();
        } else {
          const written = await tx
            .insert(planMeals)
            .values({ kitchenId, date: fill.date, meal: dinnerMeal, people: defaultPeople, recipeId: fill.recipeId })
            .onConflictDoUpdate({
              target: [planMeals.kitchenId, planMeals.date, planMeals.meal],
              set: { recipeId: fill.recipeId },
              setWhere: and(isNull(planMeals.recipeId), isNull(planMeals.awayKind)),
            })
            .returning({ date: planMeals.date });
          // A day that had no dinner starts its new one without side dishes left from an old one.
          if (written.length) await deleteItems(tx, kitchenId, fill.date);
        }
      }
    });
    const created: CreatedWeek = { fills: result.fills, note: result.note };
    return c.json(created);
  });

  // One gentle swap that uses up a leftover. Accepting it is a plain dinner change, and so is undoing it.
  routes.post("/api/plan/weeks/:monday/reduce-waste", member, async (c) => {
    const monday = c.req.param("monday");
    if (!isDate(monday) || mondayOf(monday) !== monday) return c.json(mondayError, 400);
    const today = todayFrom((await readBody(c.req)).today);
    const result: ReduceWaste = reduceWaste(await plannerInput(c.get("member").kitchenId, monday, today, c.get("member").language));
    return c.json(result);
  });

  // Fill empty lunches ("empty") or New lunch week ("all"): Monday to Friday, plain code, every lunch editable after.
  routes.post("/api/plan/weeks/:monday/lunches", member, async (c) => {
    const monday = c.req.param("monday");
    if (!isDate(monday) || mondayOf(monday) !== monday) return c.json(mondayError, 400);
    const { kitchenId, userId, language, meals } = c.get("member");
    if (!meals.includes("lunch")) return c.json({ error: "Lunch is off in this kitchen. Turn it on under Meals on your profile." }, 400);
    const body = await readBody(c.req);
    if (body.mode !== "empty" && body.mode !== "all") return c.json({ error: "Fill the empty lunches or make a new lunch week." }, 400);
    const [input, { days, summaries }, beforeRows] = await Promise.all([
      plannerInput(kitchenId, monday, todayFrom(body.today), language),
      loadPlan(kitchenId, monday, [dinnerMeal, "lunch"]),
      db
        .select({ recipeId: planItems.recipeId })
        .from(planItems)
        .where(and(eq(planItems.kitchenId, kitchenId), eq(planItems.date, addDays(monday, -1)), eq(planItems.meal, "lunch"))),
    ]);
    const linesOf = new Map(input.recipes.map((recipe) => [recipe.id, recipe]));
    const weekdays = days.slice(0, 5);
    const result = fillLunches({
      mode: body.mode,
      days: weekdays.map((day) => ({ date: day.date, people: day.lunch!.people, planned: day.lunch!.planned, recipeIds: day.lunch!.items.map((item) => item.recipe.id) })),
      before: beforeRows.map((row) => row.recipeId),
      dinners: Object.fromEntries(weekdays.map((day) => [addDays(day.date, -1), day.lunch!.lastNight])),
      recipes: summaries.map((summary) => ({ ...summary, ingredientIds: (linesOf.get(summary.id)?.lines ?? []).map((line) => line.ingredient.id) })),
      spare: [...leftoverIngredients(input.days, input.children, linesOf)],
      language,
    });
    for (const fill of result.fills) {
      const write = async (tx: Queries) => {
        await deleteItems(tx, kitchenId, fill.date, "lunch");
        if (fill.items.length) await tx.insert(planItems).values(fill.items.map((item, position) => ({ kitchenId, date: fill.date, meal: "lunch" as const, position, ...item })));
      };
      if (body.mode === "empty") {
        // Only a lunch with no row is filled, even if someone planned it a moment ago.
        await db.transaction(async (tx) => {
          const [made] = await tx
            .insert(planMeals)
            .values({ kitchenId, date: fill.date, meal: "lunch", people: weekdays.find((day) => day.date === fill.date)!.lunch!.people, leftoverPortions: fill.leftoverPortions })
            .onConflictDoNothing()
            .returning({ date: planMeals.date });
          if (made) await write(tx);
        });
      } else {
        await changeMeal(kitchenId, fill.date, "lunch", fill.leftoverPortions ? { leftoverPortions: fill.leftoverPortions } : { dishes: true }, userId, write);
      }
    }
    return c.json({ note: result.note });
  });

  // Takes back what Create week put in, leaving any day changed since then as it is.
  routes.post("/api/plan/weeks/:monday/undo-create", member, async (c) => {
    const monday = c.req.param("monday");
    if (!isDate(monday) || mondayOf(monday) !== monday) return c.json(mondayError, 400);
    const { kitchenId } = c.get("member");
    const body = await readBody(c.req);
    const dates = weekDates(monday);
    const fills: unknown[] = Array.isArray(body.fills) ? body.fills : [];
    const valid = fills.every((fill) => {
      const { date, childId, recipeId } = (fill ?? {}) as Body;
      return (
        typeof date === "string" && dates.includes(date) && typeof recipeId === "string" && uuidPattern.test(recipeId) && (childId === null || typeof childId === "string")
      );
    });
    if (!valid || fills.length > 7 * 8) return c.json({ error: "That is not what Create week did." }, 400);
    for (const fill of fills as CreatedWeek["fills"]) {
      if (fill.childId === null) {
        await db
          .update(planMeals)
          .set({ recipeId: null })
          .where(
            and(eq(planMeals.kitchenId, kitchenId), eq(planMeals.date, fill.date), eq(planMeals.meal, dinnerMeal), eq(planMeals.recipeId, fill.recipeId), eq(planMeals.fromFreezer, false)),
          );
        continue;
      }
      const childId = await ownChildId(kitchenId, fill.childId);
      if (!childId) continue;
      const what = fill.sameAsDinner
        ? eq(childMeals.kind, "same-as-dinner")
        : and(eq(childMeals.kind, "recipe"), eq(childMeals.recipeId, fill.recipeId), eq(childMeals.fromFreezer, false));
      await db.delete(childMeals).where(and(eq(childMeals.childId, childId), eq(childMeals.date, fill.date), eq(childMeals.meal, dinnerMeal), what));
    }
    return c.body(null, 204);
  });

  async function parseRule(kitchenId: string, body: Body) {
    const childId = body.childId === null || body.childId === undefined ? null : await ownChildId(kitchenId, body.childId);
    if (childId === undefined) return { error: "No such child." };
    const op = body.op as RuleOp;
    if (!ruleOps.includes(op)) return { error: "Pick at least or at most." };
    const n = body.n;
    if (!Number.isInteger(n) || (n as number) < 0 || (n as number) > 7) return { error: "The number must be from 0 to 7." };
    const what = typeof body.what === "string" ? body.what.trim() : "";
    if (!what || what.length > 40) return { error: "Pick a main type or a tag." };
    return { childId, op, n: n as number, what };
  }

  routes.post("/api/rules", member, async (c) => {
    const { kitchenId } = c.get("member");
    const rule = await parseRule(kitchenId, await readBody(c.req));
    if ("error" in rule) return c.json(rule, 400);
    const [row] = await db
      .insert(rules)
      .values({ kitchenId, ...rule })
      .returning({ id: rules.id });
    return c.json({ id: row!.id }, 201);
  });

  routes.put("/api/rules/:id", member, async (c) => {
    const { kitchenId } = c.get("member");
    const id = c.req.param("id");
    if (!uuidPattern.test(id)) return c.json({ error: "No such rule." }, 404);
    const rule = await parseRule(kitchenId, await readBody(c.req));
    if ("error" in rule) return c.json(rule, 400);
    const [row] = await db
      .update(rules)
      .set(rule)
      .where(and(eq(rules.id, id), eq(rules.kitchenId, kitchenId)))
      .returning({ id: rules.id });
    if (!row) return c.json({ error: "No such rule." }, 404);
    return c.json({ id });
  });

  routes.delete("/api/rules/:id", member, async (c) => {
    const id = c.req.param("id");
    if (!uuidPattern.test(id)) return c.json({ error: "No such rule." }, 404);
    const [row] = await db
      .delete(rules)
      .where(and(eq(rules.id, id), eq(rules.kitchenId, c.get("member").kitchenId)))
      .returning({ id: rules.id });
    if (!row) return c.json({ error: "No such rule." }, 404);
    return c.body(null, 204);
  });

  return routes;
}
