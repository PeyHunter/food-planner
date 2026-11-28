import { and, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import type { Language } from "../shared/profile.ts";
import type { RecipeInput } from "../shared/recipes.ts";
import { rygbrodRecipes, type RygbrodRecipe } from "../shared/rygbrod-recipes.ts";
import { starterRecipeInputs } from "../shared/starter-recipes.ts";
import type { AppDependencies } from "./app.ts";
import type { Database } from "./db.ts";
import { fetchDishPhoto, fetchPublic, pageTimeoutMs, type OpenUrl } from "./link-recipe.ts";
import type { PhotoStore } from "./photos.ts";
import { insertRecipe, kitchenMember, type MemberEnv, type Tx } from "./recipes.ts";
import { kitchenSeeds, kitchens, photos, recipeTypes, recipes } from "./schema.ts";

/** Locks the kitchen row so two adds at once can't both go in. */
async function lockKitchen(tx: Tx, kitchenId: string) {
  const [row] = await tx.select({ kids: kitchens.kids, starterAddedAt: kitchens.starterAddedAt }).from(kitchens).where(eq(kitchens.id, kitchenId)).for("update");
  return row!;
}

async function addAll(tx: Tx, kitchenId: string, userId: string | null, language: Language, kids: boolean, extras: RecipeInput[] = []) {
  for (const input of [...starterRecipeInputs(language, kids), ...extras]) await insertRecipe(tx, kitchenId, userId, input);
  await tx.update(kitchens).set({ starterAddedAt: sql`coalesce(${kitchens.starterAddedAt}, now())` }).where(eq(kitchens.id, kitchenId));
}

/** Gives a new kitchen the starter recipes (and any extras for this kitchen) the first time; later calls do nothing. */
export async function addStarterRecipesOnce({ db }: Database, kitchenId: string, language: Language, extras: RecipeInput[] = []) {
  return db.transaction(async (tx) => {
    const kitchen = await lockKitchen(tx, kitchenId);
    if (kitchen.starterAddedAt) return false;
    await addAll(tx, kitchenId, null, language, kitchen.kids, extras);
    return true;
  });
}

export const rygbrodSeed = "rygbrod-2026-11";

/**
 * Gives a kitchen the rygbrødsmadder once: a kitchen that deletes one doesn't get it back. Titles it already has are skipped.
 * `photos` downloads each dish photo in the background; it never rejects, so startup doesn't wait on or crash from it.
 */
export async function addRygbrodOnce(
  database: Database,
  store: PhotoStore,
  kitchenId: string,
  language: Language,
  { list = rygbrodRecipes, open = fetchPublic }: { list?: RygbrodRecipe[]; open?: OpenUrl } = {},
) {
  const added = await database.db.transaction(async (tx) => {
    await lockKitchen(tx, kitchenId);
    const [done] = await tx.select().from(kitchenSeeds).where(and(eq(kitchenSeeds.kitchenId, kitchenId), eq(kitchenSeeds.seed, rygbrodSeed)));
    if (done) return undefined;
    const have = new Set((await tx.select({ title: recipes.title }).from(recipes).where(eq(recipes.kitchenId, kitchenId))).map((row) => row.title.toLowerCase()));
    // A kitchen that already wrote "rygbrødsmadder" keeps its spelling instead of getting a second category.
    const spelling = new Map(
      (await tx.selectDistinct({ type: recipeTypes.type }).from(recipeTypes).innerJoin(recipes, eq(recipes.id, recipeTypes.recipeId)).where(eq(recipes.kitchenId, kitchenId))).map(
        (row) => [row.type.toLowerCase(), row.type],
      ),
    );
    const inserted: { recipeId: string; imageUrl: string }[] = [];
    for (const recipe of list) {
      const input = { ...recipe[language], types: recipe[language].types.map((type) => spelling.get(type.toLowerCase()) ?? type) };
      if (have.has(input.title.toLowerCase())) continue;
      have.add(input.title.toLowerCase());
      inserted.push({ recipeId: await insertRecipe(tx, kitchenId, null, input), imageUrl: recipe.imageUrl });
    }
    await tx.insert(kitchenSeeds).values({ kitchenId, seed: rygbrodSeed });
    return inserted;
  });
  return { added: added?.length ?? 0, photos: added ? addSeedPhotos(database, store, added, open) : Promise.resolve(0) };
}

/** Saves each recipe's dish photo as its main photo. A photo that can't be had is logged and skipped. Resolves to how many were saved. */
async function addSeedPhotos(database: Database, store: PhotoStore, items: { recipeId: string; imageUrl: string }[], open: OpenUrl) {
  let saved = 0;
  for (const { recipeId, imageUrl } of items) {
    try {
      const dataUrl = await fetchDishPhoto(URL.parse(imageUrl) ?? undefined, AbortSignal.timeout(pageTimeoutMs), open);
      if (!dataUrl) throw new Error("no picture");
      const photo = await store.save(Buffer.from(dataUrl.split(",")[1]!, "base64"));
      await database.db.insert(photos).values({ ...photo, recipeId, role: "main" });
      saved++;
    } catch (error) {
      console.error(`rygbrød photo for ${recipeId} from ${imageUrl} failed: ${(error as Error).message}`);
    }
  }
  return saved;
}

/** The "Add 15 starter recipes" button on an empty recipe list. */
export function createStarterRoutes({ database, now }: AppDependencies) {
  const routes = new Hono<MemberEnv>();
  const member = kitchenMember({ database, now });

  routes.post("/api/recipes/starter", member, async (c) => {
    const { kitchenId, userId, language } = c.get("member");
    const added = await database.db.transaction(async (tx) => {
      const kitchen = await lockKitchen(tx, kitchenId);
      const [some] = await tx.select({ id: recipes.id }).from(recipes).where(eq(recipes.kitchenId, kitchenId)).limit(1);
      if (some) return false;
      await addAll(tx, kitchenId, userId, language, kitchen.kids);
      return true;
    });
    if (!added) return c.json({ error: "Your kitchen already has recipes." }, 409);
    return c.json({ added: starterRecipeInputs(language, true).length }, 201);
  });

  return routes;
}
