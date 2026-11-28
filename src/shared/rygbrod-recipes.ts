import type { RecipeInput } from "./recipes.ts";

/** One open sandwich in both languages. imageUrl is the dish photo on the source page; the server downloads it, it is never committed. */
export type RygbrodRecipe = { imageUrl: string; da: RecipeInput; en: RecipeInput };

/** Every kitchen gets these once (seed "rygbrod-2026-11"). Each feeds 1: two slices of rye bread. */
export const rygbrodRecipes: RygbrodRecipe[] = [
  // Placeholder: the real eight, with their source pages and photos, replace this one.
  {
    imageUrl: "https://example.com/aeggemad-med-tomat.jpg",
    da: {
      title: "Æggemad med tomat",
      description: "Æg og tomat på rugbrød.",
      feeds: 1,
      minutes: 15,
      meals: ["lunch"],
      sourceUrl: "https://example.com/aeggemad-med-tomat",
      types: ["Vegetarian", "Rygbrødsmadder"],
      tags: [],
      ageFromMonths: null,
      ageToMonths: null,
      lines: [
        { amount: 2, unit: "pcs", ingredient: "Rugbrød", note: "skiver" },
        { amount: 2, unit: "pcs", ingredient: "Æg", note: "hårdkogte" },
        { amount: 1, unit: "pcs", ingredient: "Tomat", note: "i skiver" },
      ],
      steps: ["Kog æggene i 9 minutter, køl dem af og skær dem i skiver.", "Læg æg og tomat på rugbrødet. Drys med salt og peber."],
    },
    en: {
      title: "Æggemad med tomat",
      description: "Egg and tomato on rye bread.",
      feeds: 1,
      minutes: 15,
      meals: ["lunch"],
      sourceUrl: "https://example.com/aeggemad-med-tomat",
      types: ["Vegetarian", "Rygbrødsmadder"],
      tags: [],
      ageFromMonths: null,
      ageToMonths: null,
      lines: [
        { amount: 2, unit: "pcs", ingredient: "Rye bread", note: "slices" },
        { amount: 2, unit: "pcs", ingredient: "Egg", note: "hard-boiled" },
        { amount: 1, unit: "pcs", ingredient: "Tomato", note: "sliced" },
      ],
      steps: ["Boil the eggs for 9 minutes, cool them and slice them.", "Put egg and tomato on the rye bread. Add salt and pepper."],
    },
  },
];
