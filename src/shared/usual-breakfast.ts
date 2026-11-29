import type { Unit } from "./units.ts";

/** One thing a person has every breakfast: an ingredient and how much, like 3 pcs Egg. */
export type UsualItemInput = { ingredient: string; amount: number; unit: Unit };
export type UsualItem = UsualItemInput & { position: number };
export type UsualWho = { userId: string; name: string } | { childId: string; name: string };
/** A login in the kitchen or a child, with their usual breakfast (empty until set). */
export type UsualPerson = { who: UsualWho; items: UsualItem[] };

export const maxUsualItems = 8;
export const maxUsualAmount = 10_000;
