import { useEffect, useState } from "react";
import { t } from "../i18n.ts";
import { sortCategories } from "../../shared/recipes.ts";
import { listCategories, listHiddenCategories, setCategoryHidden } from "./api.ts";

/** Hide or show categories. A hidden one leaves the recipe form, filters and shelves; recipes keep it. */
export function CategoriesScreen() {
  const [all, setAll] = useState<string[]>();
  const [hidden, setHidden] = useState<string[]>([]);
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    Promise.all([listCategories(), listHiddenCategories()]).then(
      ([shown, off]) => {
        setAll(sortCategories([...shown, ...off]));
        setHidden(off);
      },
      (error: Error) => setProblem(error.message),
    );
  }, []);

  const flip = async (category: string) => {
    try {
      setHidden(await setCategoryHidden(category, !hidden.includes(category)));
      setProblem(undefined);
    } catch (error) {
      setProblem((error as Error).message);
    }
  };

  return (
    <section className="categories-screen">
      <nav className="bar">
        <a className="back" href="#/recipes/list" aria-label="Back to recipes">
          ←
        </a>
        <h2>{t("Categories")}</h2>
        <span />
      </nav>
      <p className="hint">{t("Hide a category you don't use. Recipes keep it, so showing it again brings everything back.")}</p>
      {problem && <p role="alert">{problem}</p>}
      <ul className="category-rows">
        {all?.map((category) => {
          const off = hidden.includes(category);
          return (
            <li key={category}>
              <span className={off ? "off" : ""}>{t(category)}</span>
              <button type="button" className="chip" aria-pressed={!off} aria-label={t(off ? "Show {category}" : "Hide {category}", { category: t(category) })} onClick={() => flip(category)}>
                {off ? t("Hidden") : t("Shown")}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
