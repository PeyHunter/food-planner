import { expect, test } from "vitest";
import { switchLanguage } from "../src/web/i18n.ts";
import { kidsTabLabel } from "../src/web/kids/labels.ts";

test("a kitchen with Vilje and Konrad gets a Kids tab", () => {
  switchLanguage("en");
  expect(kidsTabLabel(["Vilje", "Konrad"])).toBe("Kids");
  switchLanguage("da");
  expect(kidsTabLabel(["Vilje", "Konrad"])).toBe("Børn");
  switchLanguage("en");
});

test("one child names the tab", () => {
  expect(kidsTabLabel(["Runi Lee"])).toBe("Runi Lee");
  expect(kidsTabLabel(["Vilje"])).toBe("Vilje");
  expect(kidsTabLabel([])).toBe("Kids");
});
