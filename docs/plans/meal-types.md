# Plan: breakfast, lunch and smarter recipes

Status: agreed with the user on 2026-11-28 (grilling session). Replaces the earlier proposal. Ships in six steps, one PR each.

## Recipes

- Every recipe answers four questions on the form, each a row of buttons:
  - **Meal**: Breakfast, Lunch, Dinner (one or more). Existing recipes start as Dinner.
  - **Main**: the categories (built-in five plus the kitchen's own).
  - **For**: Everyone, or Baby with an age range in months.
  - **Freezes**: Yes or No (the `freezable` tag underneath).
- **Age marks baby food, nothing else.** The `for Runi` tag goes. Tagged recipes without a range get 6 to 36 months.
- **Hide categories.** A kitchen can hide any category, built-in ones too. Hidden ones leave the form, filters and shelves. Recipes keep them, so unhiding brings everything back. A rule on a hidden category shows a plain warning.
- **Shelves build themselves** on the Recipes tab from those answers: Breakfasts, Lunches, each category with a few recipes (Rygbrødsmadder), the baby's food, Freezer friendly.
- **Rygbrødsmadder in every kitchen**, added once (a kitchen that deletes one does not get it back): smørbønne- og sardinmos (sardines without tomato), plantepostej med rødbeder, sildemad med æg, æggemad med tomat, tunmousse, vegetarisk hønsesalat, laks med rygeost, avocado med æg. Each feeds 1 person (2 slices), Meal Lunch, category Rygbrødsmadder. Each keeps its web source link. The server downloads the source's dish photo to the photo volume; photos are never committed to the repo, and can be replaced any time.

## Week

- A **Meals** switch per kitchen turns Lunch and Breakfast on. Off by default.
- Day card: dinner big on top, then lunch and breakfast as smaller lines under it. Each meal has its own − N + people count.
- **Lunch** shows Monday to Friday; Saturday and Sunday can be added. A lunch holds several recipes (default two different madder per person), each editable.
- **Leftovers** (lunch and dinner) has two parts: *from last night* adds the chosen number of portions to that dinner; *from the freezer* takes one portion out and buys nothing.
- **Fill empty lunches** and **New lunch week**: leftovers when the dinner before can stretch (stew, soup, pasta, freezable), otherwise two different madder, never the same as yesterday, preferring madder that use up food already bought. Plain code, no AI. Always editable.
- **Breakfast**: each person has a usual breakfast that repeats all 7 days. Any day can be changed or skipped. Peyton: 3 eggs, 150 g Greek yogurt. Ronja: 3 eggs, 150 g vegan yogurt.
- **Runi** gets breakfast and lunch lines with her dinner choices (her recipe, same as adults mashed, leftovers, her freezer) and a usual breakfast, empty until set.
- Rules and Create week stay dinner only.

## Shopping

- Every meal merges into one line per item ("4 packs of 10 eggs"). Tap a line to see the days and recipes it comes from.
- Round down when you would be short by 5% or less, and say so ("2 eggs short").

## Freezer

- One Freezer screen with a Kitchen | child switch.

## Steps

1. Recipe questions, age-only baby food, hide categories, shelves, the rygbrødsmadder.
2. Schema: `plan_meals`, `plan_items` and `child_meals` keyed by (day, meal). Dinner rows copied over and the old tables dropped in the same transaction (the API shape is unchanged, so no views are needed). No visible change. Backup taken 2026-11-28 and the user said OK.
3. Week screen: Meals switch, lunch and breakfast lines, Leftovers, Runi's lines, people per meal, Fill buttons.
4. Usual breakfast per person.
5. Shopping: merged lines, sources on tap, 5% round-down.
6. One Freezer screen.
