import { t } from "../i18n.ts";

/** "This rule uses Vegetables, which is hidden." once for each hidden category a rule counts. */
export function HiddenRuleNote({ rules, hidden }: { rules: { what: string }[]; hidden: string[] }) {
  const used = [...new Set(rules.map((rule) => rule.what))].filter((what) => hidden.includes(what));
  return used.map((what) => (
    <p key={what} className="hint hidden-rule" role="note">
      {t("This rule uses {category}, which is hidden.", { category: t(what) })}
    </p>
  ));
}
