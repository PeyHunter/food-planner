import { isBuiltInType, sortCategories, type RecipeSummary } from "./recipes.ts";
import { isChildRecipe } from "./week.ts";

/** A row on the Recipes tab. `label` is English for t(), filled from `values`. */
export type Shelf = { id: string; label: string; values?: Record<string, string>; recipes: RecipeSummary[] };

/** A kitchen category gets its own shelf once it has this many recipes. */
export const categoryShelfMin = 3;

/** The shelves the Recipes tab shows above the grid, built from each recipe's answers. Empty shelves are left out.
 * `recipes` is the grown-ups' book; baby food only shows on the child's own shelf, taken from `child.recipes`. */
export function shelves(recipes: RecipeSummary[], { hidden, child }: { hidden: string[]; child?: { name: string; recipes: RecipeSummary[] } }): Shelf[] {
  const custom = sortCategories(recipes.flatMap((recipe) => recipe.types)).filter((type) => !isBuiltInType(type) && !hidden.includes(type));
  const all: Shelf[] = [
    { id: "meal:breakfast", label: "Breakfasts", recipes: recipes.filter((recipe) => recipe.meals.includes("breakfast")) },
    { id: "meal:lunch", label: "Lunches", recipes: recipes.filter((recipe) => recipe.meals.includes("lunch")) },
    ...custom
      .map((type): Shelf => ({ id: `type:${type}`, label: type, recipes: recipes.filter((recipe) => recipe.types.includes(type)) }))
      .filter((shelf) => shelf.recipes.length >= categoryShelfMin),
    ...(child ? [{ id: "child", label: "{name}'s food", values: { name: child.name }, recipes: child.recipes.filter(isChildRecipe) }] : []),
    { id: "freezer", label: "Freezer friendly", recipes: recipes.filter((recipe) => recipe.tags.includes("freezable")) },
  ];
  return all.filter((shelf) => shelf.recipes.length > 0);
}
