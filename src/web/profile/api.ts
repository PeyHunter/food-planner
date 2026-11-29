import type { KitchenMeals, Profile, ProfileChange } from "../../shared/profile.ts";
import { call, json } from "../recipes/api.ts";

export const getProfile = () => call<Profile>("/api/profile");
export const saveProfile = (change: ProfileChange) => call<Profile>("/api/profile", json("PUT", change));
export const getMeals = () => call<KitchenMeals>("/api/kitchen/meals");
export const saveMeals = (change: Partial<KitchenMeals>) => call<KitchenMeals>("/api/kitchen/meals", json("PUT", change));
