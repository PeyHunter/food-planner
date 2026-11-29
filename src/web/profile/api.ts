import type { KitchenMeals, Profile, ProfileChange } from "../../shared/profile.ts";
import type { UsualPerson } from "../../shared/usual-breakfast.ts";
import { call, json } from "../recipes/api.ts";

export const getProfile = () => call<Profile>("/api/profile");
export const saveProfile = (change: ProfileChange) => call<Profile>("/api/profile", json("PUT", change));
export const getMeals = () => call<KitchenMeals>("/api/kitchen/meals");
export const saveMeals = (change: Partial<KitchenMeals>) => call<KitchenMeals>("/api/kitchen/meals", json("PUT", change));
export const getUsualBreakfasts = () => call<UsualPerson[]>("/api/kitchen/usual-breakfasts");
export const saveUsualBreakfast = (kind: "user" | "child", id: string, items: { ingredient: string; amount: number; unit: string }[]) =>
  call<UsualPerson>(`/api/kitchen/usual-breakfasts/${kind}/${id}`, json("PUT", { items }));
