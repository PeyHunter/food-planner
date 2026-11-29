import { useEffect, useState } from "react";
import { t } from "../i18n.ts";
import type { ChildView } from "../../shared/children.ts";
import type { FreezerItem } from "../../shared/week.ts";
import { ChildFreezer } from "../kids/ChildFreezer.tsx";
import { getChildren } from "../kids/api.ts";
import { addToFreezer, getFreezer } from "./api.ts";
import { TypeStickers } from "./RecipePage.tsx";

/** The Freezer: the kitchen's, or one child's when `child` (from ?child=<id>) names one. The switch shows only when there are kids. */
export function FreezerScreen({ child }: { child: string | null }) {
  const [kids, setKids] = useState<ChildView[]>();
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    getChildren().then(setKids, (error: Error) => setProblem(error.message));
  }, []);

  // An unknown id falls back to the kitchen's freezer rather than an empty page.
  const kid = kids?.find((entry) => entry.id === child);
  // Wait for the kids before showing the kitchen, so a child link doesn't flash the kitchen first.
  const ready = kids !== undefined || problem !== undefined || child === null;
  const show = (id: string | null) => window.location.replace(id ? `#/recipes/freezer?child=${encodeURIComponent(id)}` : "#/recipes/freezer");

  return (
    <section className="freezer">
      <nav className="bar">
        <a className="back" href="#/recipes" aria-label={t("Back to recipes")}>
          ←
        </a>
        <h2>
          <span aria-hidden="true">❄ </span>{t("Freezer")}
        </h2>
        <span />
      </nav>
      {kids && kids.length > 0 && (
        <div className="chips freezer-switch" role="group" aria-label={t("Whose freezer?")}>
          <button type="button" className="chip" aria-pressed={!kid} onClick={() => show(null)}>
            {t("Kitchen")}
          </button>
          {kids.map((entry) => (
            <button key={entry.id} type="button" className="chip kid" aria-pressed={entry.id === kid?.id} onClick={() => show(entry.id)}>
              🧒 {entry.name}
            </button>
          ))}
        </div>
      )}
      {problem && <p role="alert">{problem}</p>}
      {kid ? <ChildFreezer key={kid.id} kid={kid} /> : ready && <KitchenFreezer />}
    </section>
  );
}

/** What is in the kitchen's freezer, with − / + to put it right. */
function KitchenFreezer() {
  const [items, setItems] = useState<FreezerItem[]>();
  const [problem, setProblem] = useState<string>();

  const load = () =>
    getFreezer().then(
      (found) => (setItems(found), setProblem(undefined)),
      (error: Error) => setProblem(error.message),
    );

  useEffect(() => {
    void load();
  }, []);

  const change = async (recipeId: string, add: number) => {
    try {
      const { count } = await addToFreezer(recipeId, add);
      setItems((list) => list?.map((item) => (item.recipe.id === recipeId ? { ...item, count } : item)));
    } catch (error) {
      setProblem((error as Error).message);
      await load();
    }
  };

  return (
    <>
      {problem && <p role="alert">{problem}</p>}
      {items && items.length === 0 && <p className="hint">{t("Nothing in the freezer. After you cook a freezable dish, press \"I made this\" and put the spare portions here.")}</p>}
      <ul className="freezer-rows">
        {items?.map(({ recipe, count }) => (
          <li key={recipe.id} className={`panel freezer-row${count === 0 ? " gone" : ""}`}>
            <a href={`#/recipes/${recipe.id}`} className="freezer-dish">
              {recipe.mainPhoto ? <img src={recipe.mainPhoto.url} alt="" loading="lazy" /> : <span className="no-photo" aria-hidden="true" />}
              <span className="freezer-text">
                <strong>{recipe.title}</strong>
                <TypeStickers recipe={recipe} />
              </span>
            </a>
            <div className="stepper" role="group" aria-label={`Portions of ${recipe.title}`}>
              <button type="button" aria-label={`One less ${recipe.title}`} disabled={count === 0} onClick={() => void change(recipe.id, -1)}>
                −
              </button>
              <output aria-live="polite">
                {count} {count === 1 ? t("portion") : t("portions")}
              </output>
              <button type="button" aria-label={`One more ${recipe.title}`} onClick={() => void change(recipe.id, 1)}>
                +
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
