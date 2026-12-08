import type { Ingredient, IngredientRow, IngredientSettings, IngredientSuggestion, PhotoRecipeDraft, Recipe, RecipeInput, RecipeSummary, ShareLink, SharedRecipe } from "../../shared/recipes.ts";
import type { Idea } from "../../shared/can-make.ts";
import { isChildRecipe, type FreezerItem } from "../../shared/week.ts";
import { locale, t } from "../i18n.ts";

// Answers to GETs are kept for a short while, so going back to a screen shows at once instead of waiting on the server.
// Any change (POST, PUT, DELETE) empties the store, so your own edits always show. Other people's edits show within
// 30 seconds, or straight away when the app comes back to the front.
const fresh = 30_000;
const kept = new Map<string, { at: number; value: Promise<unknown> }>();
export const forgetAnswers = () => kept.clear();
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && forgetAnswers());

/** A GET with `cache: "no-store"` always asks the server: for screens that poll, like the shared shopping list. */
export async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const isRead = (init?.method ?? "GET") === "GET";
  if (!isRead) forgetAnswers();
  const keep = isRead && init?.cache !== "no-store";
  const hit = keep ? kept.get(path) : undefined;
  if (hit && Date.now() - hit.at < fresh) return hit.value as Promise<T>;
  const value = send<T>(path, init);
  if (keep) {
    kept.set(path, { at: Date.now(), value });
    value.catch(() => kept.get(path)?.value === value && kept.delete(path));
  }
  return value;
}

async function send<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new Error(t("Can't reach the server right now. Try again in a moment."));
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    // The server answers in English; known messages show in the app's language.
    throw new Error(t(body.error ?? "That didn't work. Try again."));
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export const listRecipes = (q: string) => call<RecipeSummary[]>(`/api/recipes?q=${encodeURIComponent(q)}`);
/** The grown-ups' recipe book: child recipes (with an age range) live on the kids tab instead. */
export const listBookRecipes = async (q: string) => (await listRecipes(q)).filter((recipe) => !isChildRecipe(recipe));
export const getRecipe = (id: string) => call<Recipe>(`/api/recipes/${id}`);
export const createRecipe = (input: RecipeInput) => call<{ id: string }>("/api/recipes", json("POST", input));
export const updateRecipe = (id: string, input: RecipeInput) => call<{ id: string }>(`/api/recipes/${id}`, json("PUT", input));
/** Fifteen everyday dinners in your language; only for a kitchen with no recipes yet. */
export const addStarterRecipes = () => call<{ added: number }>("/api/recipes/starter", { method: "POST" });
export const deleteRecipe = (id: string) => call<void>(`/api/recipes/${id}`, { method: "DELETE" });
export const listIngredients = (q: string) => call<IngredientRow[]>(`/api/ingredients?all=1&q=${encodeURIComponent(q)}`);
export const saveIngredient = (id: string, settings: IngredientSettings) => call<Ingredient>(`/api/ingredients/${id}`, json("PUT", settings));
export const deleteIngredient = (id: string) => call<void>(`/api/ingredients/${id}`, { method: "DELETE" });
export const getFreezer = () => call<FreezerItem[]>("/api/freezer");
/** A negative `add` takes portions out. */
export const addToFreezer = (recipeId: string, add: number) => call<{ count: number }>(`/api/freezer/${recipeId}`, json("POST", { add }));
export const suggestIngredients = (q: string) => call<IngredientSuggestion[]>(`/api/ingredients?q=${encodeURIComponent(q)}`);
/** Every built-in type first, then custom categories used in this kitchen, minus the hidden ones. */
export const listCategories = () => call<string[]>("/api/categories");
export const listHiddenCategories = () => call<string[]>("/api/categories/hidden");
/** Returns the hidden list after the change. */
export const setCategoryHidden = (category: string, hidden: boolean) => call<string[]>("/api/categories/hidden", json("PUT", { category, hidden }));
/** Recipes found on the web that use the ingredients the cook has; the server searches, so this can take about 20 seconds. */
export const findIdeas = (have: string[]) => call<{ ideas: Idea[] }>("/api/recipes/ideas-from-web", json("POST", { have }));

export const turnShareOn = (id: string) => call<ShareLink>(`/api/recipes/${id}/share`, { method: "POST" });
export const turnShareOff = (id: string) => call<ShareLink>(`/api/recipes/${id}/share`, { method: "DELETE" });
export const getShared = (token: string) => call<SharedRecipe>(`/api/share/${encodeURIComponent(token)}`);
export const saveShared = (token: string) => call<{ id: string; alreadyYours: boolean }>(`/api/share/${encodeURIComponent(token)}/save`, { method: "POST" });

/** XMLHttpRequest rather than fetch, because only it reports how much of the photo has been sent. `onProgress` gets 0 to 1. */
export function uploadPhoto(recipeId: string, photo: File, role: "main" | "gallery", onProgress?: (sent: number) => void) {
  forgetAnswers();
  const form = new FormData();
  form.set("photo", photo);
  form.set("role", role);
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `/api/recipes/${recipeId}/photos`);
    request.upload.onprogress = (event) => event.lengthComputable && onProgress?.(event.loaded / event.total);
    request.onerror = () => reject(new Error("Can't reach the server right now. Try again in a moment."));
    request.onload = () => {
      if (request.status < 300) return resolve();
      let error: string | undefined;
      try {
        error = (JSON.parse(request.responseText) as { error?: string }).error;
      } catch {}
      reject(new Error(error ?? "That didn't work. Try again."));
    };
    request.send(form);
  });
}

export function logCook(recipeId: string, madeOn: string, photos: File[]) {
  const form = new FormData();
  form.set("madeOn", madeOn);
  for (const photo of photos) form.append("photos", photo);
  return call(`/api/recipes/${recipeId}/cooks`, { method: "POST", body: form });
}

/** Today on the phone's own calendar, as YYYY-MM-DD. */
export function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export const showDate = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" });

export const photoRecipeReady = () => call<{ ready: boolean }>("/api/photo-recipe");

/** Sends 1 to 10 photos of a written recipe; the server reads them into a draft for the edit form. */
const readSide = 2400;

/** A phone photo as a JPEG at most 2400 px on the long side, so ten of them fit in one upload.
 * The server shrinks further to read it; 2400 keeps the cut-out dish picture sharp. Falls back to the original. */
async function shrinkForReading(photo: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(photo, { imageOrientation: "from-image" });
    const scale = Math.min(1, readSide / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && photo.type === "image/jpeg") return photo;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
    return blob ?? photo;
  } catch {
    return photo;
  }
}

export async function readRecipePhotos(photos: File[]) {
  const form = new FormData();
  for (const photo of photos) form.append("photos", await shrinkForReading(photo), photo.name);
  return call<PhotoRecipeDraft>("/api/recipes/from-photo", { method: "POST", body: form });
}

export const go = (path: string) => {
  window.location.hash = path;
};

/** Sends a recipe page's address; the server reads it into a draft for the edit form, like Photo to recipe. */
export const readRecipeLink = (url: string) => call<PhotoRecipeDraft>("/api/recipes/from-link", json("POST", { url: url.trim() }));
