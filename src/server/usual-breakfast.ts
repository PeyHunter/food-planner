import { and, asc, eq, exists, inArray, isNotNull, or } from "drizzle-orm";
import { Hono } from "hono";
import type { ShopSection } from "../shared/recipes.ts";
import type { ShoppingIngredient } from "../shared/shopping.ts";
import { isUnit, type Unit } from "../shared/units.ts";
import { maxUsualAmount, maxUsualItems, type UsualItemInput, type UsualPerson } from "../shared/usual-breakfast.ts";
import type { AppDependencies } from "./app.ts";
import type { Database } from "./db.ts";
import { ingredientIds, kitchenMember, type MemberEnv, type Tx } from "./recipes.ts";
import { children, ingredients, kitchenMembers, kitchenSeeds, users, usualBreakfasts } from "./schema.ts";

export const usualBreakfastSeed = "usual-breakfast-2026-11";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const capitalise = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

/** `name` is whose usual it is, as the profile shows it: "Peyton", "Runi Lee". */
export type UsualRow = { userId: string | null; childId: string | null; position: number; amount: number; unit: Unit; ingredient: ShoppingIngredient; name: string };

/** Every usual breakfast item in the kitchen, for logins still in it and its children, in list order. */
export async function usualRows({ db }: Database, kitchenId: string): Promise<UsualRow[]> {
  const rows = await db
    .select({
      userId: usualBreakfasts.userId,
      childId: usualBreakfasts.childId,
      position: usualBreakfasts.position,
      amount: usualBreakfasts.amount,
      unit: usualBreakfasts.unit,
      username: users.username,
      displayName: users.displayName,
      childName: children.name,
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
    .from(usualBreakfasts)
    .innerJoin(ingredients, eq(ingredients.id, usualBreakfasts.ingredientId))
    .leftJoin(users, eq(users.id, usualBreakfasts.userId))
    .leftJoin(children, eq(children.id, usualBreakfasts.childId))
    .where(
      and(
        eq(usualBreakfasts.kitchenId, kitchenId),
        or(
          isNotNull(usualBreakfasts.childId),
          exists(db.select().from(kitchenMembers).where(and(eq(kitchenMembers.kitchenId, usualBreakfasts.kitchenId), eq(kitchenMembers.userId, usualBreakfasts.userId)))),
        ),
      ),
    )
    .orderBy(asc(usualBreakfasts.position));
  return rows.map(({ username, displayName, childName, ...row }) => ({
    ...row,
    name: childName ?? displayName ?? capitalise(username ?? ""),
    unit: row.unit as Unit,
    ingredient: { ...row.ingredient, shopSection: row.ingredient.shopSection as ShopSection, packUnit: row.ingredient.packUnit as Unit | null },
  }));
}

/** How many people in the kitchen have a usual breakfast with something in it. */
export const usualCount = (rows: UsualRow[]) => new Set(rows.map((row) => row.userId ?? `child:${row.childId}`)).size;

type Person = { userId: string; childId: null } | { userId: null; childId: string };

async function replaceItems(tx: Tx, kitchenId: string, by: string | null, person: Person, items: UsualItemInput[]) {
  await tx
    .delete(usualBreakfasts)
    .where(and(eq(usualBreakfasts.kitchenId, kitchenId), person.userId ? eq(usualBreakfasts.userId, person.userId) : eq(usualBreakfasts.childId, person.childId!)));
  if (!items.length) return;
  const idOf = await ingredientIds(tx, kitchenId, by, items.map((item) => item.ingredient));
  await tx.insert(usualBreakfasts).values(
    items.map((item, position) => ({ kitchenId, ...person, position, ingredientId: idOf.get(item.ingredient.toLowerCase())!, amount: item.amount, unit: item.unit })),
  );
}

/**
 * Gives the named logins their usual breakfast once: a kitchen that changes or empties one doesn't get it back.
 * Breakfast itself stays off; the kitchen turns it on in Profile.
 */
export async function addUsualBreakfastsOnce({ db }: Database, kitchenId: string, byLogin: Record<string, UsualItemInput[]>) {
  return db.transaction(async (tx) => {
    // The seed row is the lock: a second start at the same moment inserts nothing and stops here.
    const [first] = await tx.insert(kitchenSeeds).values({ kitchenId, seed: usualBreakfastSeed }).onConflictDoNothing().returning();
    if (!first) return false;
    const members = await tx
      .select({ id: users.id, username: users.username })
      .from(users)
      .innerJoin(kitchenMembers, eq(kitchenMembers.userId, users.id))
      .where(and(eq(kitchenMembers.kitchenId, kitchenId), inArray(users.username, Object.keys(byLogin))));
    for (const member of members) await replaceItems(tx, kitchenId, null, { userId: member.id, childId: null }, byLogin[member.username]!);
    return true;
  });
}

function readItems(body: unknown): UsualItemInput[] | { error: string } {
  const raw = body && typeof body === "object" ? (body as Record<string, unknown>).items : undefined;
  if (!Array.isArray(raw)) return { error: "Send the breakfast as a list of items." };
  if (raw.length > maxUsualItems) return { error: `A usual breakfast can have at most ${maxUsualItems} things.` };
  const items: UsualItemInput[] = [];
  for (const value of raw as unknown[]) {
    const item = (value ?? {}) as Record<string, unknown>;
    const ingredient = typeof item.ingredient === "string" ? item.ingredient.trim() : "";
    if (!ingredient) return { error: "Every item needs an ingredient." };
    if (ingredient.length > 80) return { error: "That ingredient name is too long." };
    if (items.some((other) => other.ingredient.toLowerCase() === ingredient.toLowerCase())) return { error: `${ingredient} is in the list twice.` };
    const amount = item.amount;
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || amount > maxUsualAmount) return { error: `The amount for ${ingredient} must be a number above 0.` };
    if (!isUnit(item.unit)) return { error: `Pick a unit for ${ingredient}.` };
    items.push({ ingredient, amount, unit: item.unit });
  }
  return items;
}

export function createUsualBreakfastRoutes({ database, now }: AppDependencies) {
  const { db } = database;
  const routes = new Hono<MemberEnv>();
  const member = kitchenMember({ database, now });

  async function people(kitchenId: string): Promise<UsualPerson[]> {
    const [logins, kids, rows] = await Promise.all([
      db
        .select({ id: users.id, username: users.username, displayName: users.displayName })
        .from(users)
        .innerJoin(kitchenMembers, eq(kitchenMembers.userId, users.id))
        .where(eq(kitchenMembers.kitchenId, kitchenId))
        .orderBy(asc(users.createdAt), asc(users.username)),
      db.select({ id: children.id, name: children.name }).from(children).where(eq(children.kitchenId, kitchenId)).orderBy(asc(children.createdAt), asc(children.id)),
      usualRows(database, kitchenId),
    ]);
    const itemsOf = (match: (row: UsualRow) => boolean) =>
      rows.filter(match).map((row) => ({ position: row.position, ingredient: row.ingredient.name, amount: row.amount, unit: row.unit }));
    return [
      ...logins.map((login) => ({ who: { userId: login.id, name: login.displayName ?? capitalise(login.username) }, items: itemsOf((row) => row.userId === login.id) })),
      ...kids.map((kid) => ({ who: { childId: kid.id, name: kid.name }, items: itemsOf((row) => row.childId === kid.id) })),
    ];
  }

  routes.get("/api/kitchen/usual-breakfasts", member, async (c) => c.json(await people(c.get("member").kitchenId)));

  routes.put("/api/kitchen/usual-breakfasts/:kind/:id", member, async (c) => {
    const { kitchenId, userId } = c.get("member");
    const kind = c.req.param("kind");
    const id = c.req.param("id");
    if (kind !== "user" && kind !== "child") return c.json({ error: "Pick a person or a child." }, 400);
    const [found] = !uuidPattern.test(id)
      ? []
      : kind === "user"
        ? await db.select({ id: kitchenMembers.userId }).from(kitchenMembers).where(and(eq(kitchenMembers.kitchenId, kitchenId), eq(kitchenMembers.userId, id)))
        : await db.select({ id: children.id }).from(children).where(and(eq(children.kitchenId, kitchenId), eq(children.id, id)));
    if (!found) return c.json({ error: kind === "user" ? "No such person in your kitchen." : "No such child." }, 404);
    const items = readItems(await c.req.json().catch(() => undefined));
    if ("error" in items) return c.json(items, 400);
    const person: Person = kind === "user" ? { userId: id, childId: null } : { userId: null, childId: id };
    await db.transaction((tx) => replaceItems(tx, kitchenId, userId, person, items));
    const saved = (await people(kitchenId)).find((one) => ("userId" in one.who ? one.who.userId : one.who.childId) === id)!;
    return c.json(saved);
  });

  return routes;
}
