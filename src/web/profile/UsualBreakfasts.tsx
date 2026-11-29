import { useEffect, useId, useState } from "react";
import { units } from "../../shared/units.ts";
import { maxUsualItems, type UsualPerson } from "../../shared/usual-breakfast.ts";
import { t } from "../i18n.ts";
import { suggestIngredients } from "../recipes/api.ts";
import { getUsualBreakfasts, saveUsualBreakfast } from "./api.ts";

type Draft = { ingredient: string; amount: string; unit: string };
const idOf = (person: UsualPerson) => ("userId" in person.who ? person.who.userId : person.who.childId);
const toDrafts = (person: UsualPerson): Draft[] => person.items.map((item) => ({ ingredient: item.ingredient, amount: String(item.amount), unit: item.unit }));

/** Profile > Meals: each person's usual breakfast, which goes on the Week and the shopping list every day breakfast is on. */
export function UsualBreakfasts() {
  const [people, setPeople] = useState<UsualPerson[]>();
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    getUsualBreakfasts().then(setPeople, (error: Error) => setProblem(error.message));
  }, []);

  return (
    <div className="usual-breakfasts" aria-label={t("Usual breakfast")} role="group">
      <h4>{t("Usual breakfast")}</h4>
      <p className="hint">{t("What each person has every morning. It goes on the shopping list for every day with breakfast. Change or skip a day on the Week.")}</p>
      {problem && <p role="alert">{problem}</p>}
      {people?.map((person) => <PersonBreakfast key={idOf(person)} person={person} />)}
    </div>
  );
}

function PersonBreakfast({ person }: { person: UsualPerson }) {
  const [saved, setSaved] = useState(person);
  const [drafts, setDrafts] = useState(() => toDrafts(person));
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);
  const listId = useId();
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const name = person.who.name;
  const changed = JSON.stringify(drafts) !== JSON.stringify(toDrafts(saved));

  const change = (index: number, next: Partial<Draft>) => {
    setDrafts((all) => all.map((draft, at) => (at === index ? { ...draft, ...next } : draft)));
    if (next.ingredient?.trim()) suggestIngredients(next.ingredient.trim()).then((found) => setSuggestions(found.map((item) => item.name)), () => {});
  };

  const save = async () => {
    setBusy(true);
    setProblem(undefined);
    try {
      const items = drafts.filter((draft) => draft.ingredient.trim()).map((draft) => ({ ingredient: draft.ingredient, amount: Number(draft.amount.replace(",", ".")), unit: draft.unit }));
      const next = await saveUsualBreakfast("userId" in person.who ? "user" : "child", idOf(person), items);
      setSaved(next);
      setDrafts(toDrafts(next));
    } catch (error) {
      setProblem((error as Error).message);
    }
    setBusy(false);
  };

  return (
    <section className="usual-person" aria-label={t("{name}'s usual breakfast", { name })}>
      <h5>{name}</h5>
      {drafts.length === 0 && <p className="hint">{t("Nothing yet.")}</p>}
      <datalist id={listId}>
        {suggestions.map((suggestion) => (
          <option key={suggestion} value={suggestion} />
        ))}
      </datalist>
      <ul className="usual-items">
        {drafts.map((draft, index) => {
          const n = index + 1;
          return (
            <li key={index}>
              <input aria-label={`${name}: ${t("ingredient")} ${n}`} placeholder={t("Add an ingredient")} autoComplete="off" list={listId} value={draft.ingredient} onChange={(event) => change(index, { ingredient: event.target.value })} />
              <input className="amount" aria-label={`${name}: ${t("amount")} ${n}`} inputMode="decimal" value={draft.amount} onChange={(event) => change(index, { amount: event.target.value })} />
              <select aria-label={`${name}: ${t("unit")} ${n}`} value={draft.unit} onChange={(event) => change(index, { unit: event.target.value })}>
                {units.map((unit) => (
                  <option key={unit} value={unit}>
                    {t(unit)}
                  </option>
                ))}
              </select>
              <button type="button" className="remove" aria-label={`${name}: ${t("Remove line {n}", { n })}`} onClick={() => setDrafts((all) => all.filter((_, at) => at !== index))}>
                ✕
              </button>
            </li>
          );
        })}
      </ul>
      {problem && <p role="alert">{problem}</p>}
      <div className="usual-actions">
        {drafts.length < maxUsualItems && (
          <button type="button" className="btn small white" onClick={() => setDrafts((all) => [...all, { ingredient: "", amount: "", unit: "pcs" }])}>
            {t("+ Add")}
          </button>
        )}
        {changed && (
          <button type="button" className="btn small mint" disabled={busy} onClick={() => void save()}>
            {t("Save {name}'s breakfast", { name })}
          </button>
        )}
      </div>
    </section>
  );
}
