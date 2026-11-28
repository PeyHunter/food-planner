import { useEffect, useMemo, useState } from "react";
import { t } from "../i18n.ts";
import { kidsTabLabel } from "../kids/labels.ts";
import { useKidNames } from "../kitchen.ts";
import { formatMinutes, type RecipeSummary } from "../../shared/recipes.ts";
import { isChildRecipe } from "../../shared/week.ts";
import { listHiddenCategories, listRecipes } from "./api.ts";
import { chipsFor, filterBook, sameChip, type Chip } from "./book.ts";
import { Plate } from "./BrowseScreen.tsx";
import { typeColour } from "./RecipePage.tsx";
import { StarterRecipesButton } from "./StarterRecipesButton.tsx";

const isAdult = (recipe: RecipeSummary) => !isChildRecipe(recipe);

/** Never made comes first, then the oldest cook, then the title. */
const byLeastRecent = (a: RecipeSummary, b: RecipeSummary) => (a.lastMadeOn ?? "").localeCompare(b.lastMadeOn ?? "") || a.title.localeCompare(b.title);

/** The grown-ups' recipes as a grid of cards, with search and filter chips, then photo ideas. */
export function RecipeList() {
  const [q, setQ] = useState("");
  const [recipes, setRecipes] = useState<RecipeSummary[]>();
  const [hiddenTypes, setHiddenTypes] = useState<string[]>([]);
  const [chosen, setChosen] = useState<Chip[]>([]);
  const [problem, setProblem] = useState<string>();
  // The kids' own recipes live on the kids tab; the list only says how many it leaves out.
  const [hidden, setHidden] = useState(0);
  const [loads, setLoads] = useState(0);
  const kidNames = useKidNames();

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      listRecipes(q).then(
        (found) => {
          if (!current) return;
          const book = found.filter(isAdult);
          setRecipes(book);
          setHidden(found.length - book.length);
          setProblem(undefined);
        },
        (error: Error) => current && setProblem(error.message),
      );
    }, 150);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [q, loads]);

  useEffect(() => {
    listHiddenCategories().then(setHiddenTypes, () => {});
  }, []);

  const chips = useMemo(() => chipsFor(recipes ?? []).filter((chip) => !hiddenTypes.includes(chip.value)), [recipes, hiddenTypes]);
  const shown = useMemo(() => filterBook(recipes ?? [], chosen), [recipes, chosen]);
  const ideas = useMemo(
    () =>
      (recipes ?? [])
        .filter((recipe) => recipe.mainPhoto)
        .sort(byLeastRecent)
        .slice(0, 8),
    [recipes],
  );

  const toggle = (chip: Chip) => setChosen((current) => (current.some((each) => sameChip(each, chip)) ? current.filter((each) => !sameChip(each, chip)) : [...current, chip]));

  return (
    <section className="recipe-list">
      <input type="search" className="search" placeholder={t("Search by name or ingredient")} aria-label={t("Search recipes")} value={q} onChange={(event) => setQ(event.target.value)} />
      {recipes && recipes.length > 0 && (
        <div className="chips" role="group" aria-label="Filter recipes">
          {chips.map((chip) => (
            <button
              key={`${chip.kind}:${chip.value}`}
              type="button"
              className="chip"
              aria-pressed={chosen.some((each) => sameChip(each, chip))}
              onClick={() => toggle(chip)}
            >
              {chip.value === "freezable" ? t("❄ freezable") : t(chip.value)}
            </button>
          ))}
        </div>
      )}
      {problem && <p role="alert">{problem}</p>}
      {recipes && shown.length === 0 && !q && chosen.length === 0 && (
        <div className="empty">
          <p className="big">{t("Your recipe book is empty.")}</p>
          <a className="btn small sun" href="#/recipes/new">
            {t("Add your first recipe.")}
          </a>
          <StarterRecipesButton onAdded={() => setLoads((count) => count + 1)} />
        </div>
      )}
      {recipes && shown.length === 0 && (q || chosen.length > 0) && <p className="hint">{q ? t('No recipe matches "{q}".', { q }) : t("No page matches.")}</p>}
      {hidden > 0 && (
        <p className="hint kids-hint">
          <a href="#/kids">{t("Kids' recipes are on the {tab} tab →", { tab: kidsTabLabel(kidNames) })}</a>
        </p>
      )}
      <ul className="recipe-grid">
        {shown.map((recipe) => (
          <li key={recipe.id}>
            <a className="recipe-card" href={`#/recipes/${recipe.id}`}>
              <span className="recipe-photo">{recipe.mainPhoto ? <img src={recipe.mainPhoto.url} alt="" loading="lazy" /> : <Plate />}</span>
              <span className="recipe-text">
                <strong>{recipe.title}</strong>
                {recipe.minutes !== null && <span className="recipe-time">{formatMinutes(recipe.minutes)}</span>}
                {recipe.types.length > 0 && (
                  <span className="recipe-types">
                    {recipe.types.map((type) => (
                      <span key={type} className={`sticker ${typeColour[type] ?? "sun"}`}>
                        {t(type)}
                      </span>
                    ))}
                  </span>
                )}
              </span>
            </a>
          </li>
        ))}
      </ul>
      {ideas.length > 0 && !q && chosen.length === 0 && (
        <section className="home-ideas">
          <h2 className="home-h">{t("Ideas")}</h2>
          <ul className="home-rail">
            {ideas.map((recipe) => (
              <li key={recipe.id}>
                <a className="home-idea" href={`#/recipes/${recipe.id}`}>
                  <img src={recipe.mainPhoto!.url} alt="" loading="lazy" />
                  <span>{recipe.title}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}

