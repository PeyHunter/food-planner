import { t } from "../i18n.ts";

/** The kids tab is named after the kitchen's own children: one child by name, otherwise "Kids". */
export function kidsTabLabel(names: string[]) {
  return names.length === 1 ? names[0]! : t("Kids");
}
