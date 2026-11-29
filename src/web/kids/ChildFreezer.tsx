import { useCallback, useEffect, useState } from "react";
import { t } from "../i18n.ts";
import type { ChildRecipes, ChildView } from "../../shared/children.ts";
import type { FreezerItem } from "../../shared/week.ts";
import { addChildFreezerPortion, getChildFreezer, getChildRecipes } from "./api.ts";
import "./child-freezer.css";

/** One child's freezer: what is in it, and − / + to put it right. */
export function useChildFreezer(kidId: string) {
  const [items, setItems] = useState<FreezerItem[]>();
  const [problem, setProblem] = useState<string>();

  const load = useCallback(async () => {
    try {
      setItems(await getChildFreezer(kidId));
      setProblem(undefined);
    } catch (error) {
      setProblem((error as Error).message);
    }
  }, [kidId]);

  useEffect(() => {
    void load();
  }, [load]);

  const change = async (recipeId: string, add: number) => {
    try {
      await addChildFreezerPortion(kidId, recipeId, add);
    } catch (error) {
      setProblem((error as Error).message);
    }
    await load();
  };

  return { items, problem, change };
}

/** What is in a child's freezer, what can be frozen for her, and "put a portion in". */
export function ChildFreezer({ kid }: { kid: ChildView }) {
  const { items, problem: freezerProblem, change } = useChildFreezer(kid.id);
  const [recipes, setRecipes] = useState<ChildRecipes>();
  const [recipesProblem, setRecipesProblem] = useState<string>();

  useEffect(() => {
    getChildRecipes(kid.id).then(setRecipes, (error: Error) => setRecipesProblem(error.message));
  }, [kid.id, kid.ageMonths]);

  const problem = freezerProblem ?? recipesProblem;
  const inFreezer = new Set(items?.map((item) => item.recipe.id));
  const freezable = recipes ? recipes.hers.filter((recipe) => recipe.tags.includes("freezable")) : undefined;
  const canAdd = freezable?.filter((recipe) => !inFreezer.has(recipe.id)) ?? [];

  return (
    <section className="card kid-freezer" aria-labelledby="kid-freezer-title">
      <h2 id="kid-freezer-title">{t("{name}'s freezer", { name: kid.name })}</h2>
      {problem && <p role="alert">{problem}</p>}
      {items && items.length === 0 && <p className="hint">{t("Nothing in {name}'s freezer yet.", { name: kid.name })}</p>}
      {items && items.length > 0 && (
        <ul className="kid-freezer-list">
          {items.map(({ recipe, count }) => (
            <li key={recipe.id}>
              <a href={`#/recipes/${recipe.id}`} className="kid-freezer-dish">
                {recipe.mainPhoto ? <img src={recipe.mainPhoto.url} alt="" loading="lazy" /> : <span className="plate" aria-hidden="true" />}
                <strong>{recipe.title}</strong>
                <span className="sticker sky tilt-r" aria-hidden="true">
                  ❄
                </span>
              </a>
              <div className="stepper" role="group" aria-label={t("Portions of {title}", { title: recipe.title })}>
                <button type="button" aria-label={t("One less {title}", { title: recipe.title })} disabled={count === 0} onClick={() => void change(recipe.id, -1)}>
                  −
                </button>
                <output aria-live="polite">
                  {count} {count === 1 ? t("portion") : t("portions")}
                </output>
                <button type="button" aria-label={t("One more {title}", { title: recipe.title })} onClick={() => void change(recipe.id, 1)}>
                  +
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="kid-freezer-add">
        <h3>{t("Can be frozen for {name}", { name: kid.name })}</h3>
        {freezable && canAdd.length === 0 && <p className="hint">{t("No freezable recipes to add right now.")}</p>}
        {canAdd.length > 0 && (
          <ul className="kid-freezer-choices">
            {canAdd.map((recipe) => (
              <li key={recipe.id}>
                <a href={`#/recipes/${recipe.id}`}>
                  {recipe.mainPhoto ? <img src={recipe.mainPhoto.url} alt="" loading="lazy" /> : <span className="plate" aria-hidden="true" />}
                  <strong>{recipe.title}</strong>
                  <span className="sticker sky tilt-r" aria-hidden="true">
                    ❄
                  </span>
                </a>
                <button type="button" className="btn small white" onClick={() => void change(recipe.id, 1)}>
                  {t("Put one portion in")}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** The Kids tab's short version: how many portions, and a link to her part of the Freezer screen. */
export function ChildFreezerSummary({ kid }: { kid: ChildView }) {
  const { items, problem } = useChildFreezer(kid.id);
  const portions = items?.reduce((sum, item) => sum + item.count, 0);
  return (
    <section className="card kid-freezer" aria-labelledby="kid-freezer-title">
      <h2 id="kid-freezer-title">{t("{name}'s freezer", { name: kid.name })}</h2>
      {problem && <p role="alert">{problem}</p>}
      {portions !== undefined && (
        <p className="kid-freezer-count">
          {portions === 0 ? (
            t("Nothing in {name}'s freezer yet.", { name: kid.name })
          ) : (
            <>
              <span className="sticker sky tilt-r" aria-hidden="true">
                ❄
              </span>{" "}
              {t(portions === 1 ? "1 portion in {name}'s freezer" : "{n} portions in {name}'s freezer", { n: portions, name: kid.name })}
            </>
          )}
        </p>
      )}
      <a className="btn small white" href={`#/recipes/freezer?child=${encodeURIComponent(kid.id)}`}>
        {t("Open {name}'s freezer", { name: kid.name })}
      </a>
    </section>
  );
}
