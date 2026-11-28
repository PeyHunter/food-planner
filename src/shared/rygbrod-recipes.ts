import type { RecipeInput } from "./recipes.ts";

/** One open sandwich in both languages. imageUrl is the dish photo on the source page; the server downloads it, it is never committed. */
export type RygbrodRecipe = {
  imageUrl: string;
  da: RecipeInput;
  en: RecipeInput;
};

/** Every kitchen gets these once (seed "rygbrod-2026-11"). Each feeds 1: two slices of rye bread. */
export const rygbrodRecipes: RygbrodRecipe[] = [
  {
    imageUrl:
      "https://www.sidechef.com/recipe/f8cce8b8-b11b-40fa-a8f0-35710e563791.jpeg",
    da: {
      title: "Rugbrød med smørbønne- og sardinmos",
      description: "Smørbønner moset med sardiner og citron på rugbrød.",
      feeds: 1,
      minutes: 10,
      meals: ["lunch"],
      sourceUrl:
        "https://www.sidechef.com/recipes/9968/toast_with_canned_sardines_and_white_bean_puree",
      types: ["Fish", "Rygbrødsmadder"],
      tags: [],
      ageFromMonths: null,
      ageToMonths: null,
      lines: [
        {
          amount: 2,
          unit: "pcs",
          ingredient: "Rugbrød",
          note: "skiver",
        },
        {
          amount: 120,
          unit: "g",
          ingredient: "Smørbønner",
          note: "skyllet",
        },
        {
          amount: 60,
          unit: "g",
          ingredient: "Sardiner i olie",
          note: "drænet",
        },
        {
          amount: 10,
          unit: "ml",
          ingredient: "Citronsaft",
          note: "",
        },
        {
          amount: 10,
          unit: "g",
          ingredient: "Rucola",
          note: "",
        },
      ],
      steps: [
        "Mos smørbønnerne med citronsaft og lidt salt og peber.",
        "Del sardinerne i stykker og vend dem i mosen.",
        "Smør det på rugbrødet og læg rucola på.",
      ],
    },
    en: {
      title: "Rugbrød med smørbønne- og sardinmos",
      description: "Butter beans mashed with sardines and lemon on rye bread.",
      feeds: 1,
      minutes: 10,
      meals: ["lunch"],
      sourceUrl:
        "https://www.sidechef.com/recipes/9968/toast_with_canned_sardines_and_white_bean_puree",
      types: ["Fish", "Rygbrødsmadder"],
      tags: [],
      ageFromMonths: null,
      ageToMonths: null,
      lines: [
        {
          amount: 2,
          unit: "pcs",
          ingredient: "Rye bread",
          note: "slices",
        },
        {
          amount: 120,
          unit: "g",
          ingredient: "Butter beans",
          note: "rinsed",
        },
        {
          amount: 60,
          unit: "g",
          ingredient: "Sardines in oil",
          note: "drained",
        },
        {
          amount: 10,
          unit: "ml",
          ingredient: "Lemon juice",
          note: "",
        },
        {
          amount: 10,
          unit: "g",
          ingredient: "Rocket",
          note: "",
        },
      ],
      steps: [
        "Mash the butter beans with the lemon juice and a little salt and pepper.",
        "Break the sardines into pieces and fold them into the mash.",
        "Spread it on the rye bread and top with rocket.",
      ],
    },
  },
  {
    imageUrl:
      "https://www.valdemarsro.dk/wp-content/2019/11/noeddepostej-svampe.jpg",
    da: {
      title: "Plantepostej med rødbeder",
      description:
        "Rugbrød med vegetarisk nødde- og svampepostej, syltede rødbeder og karse.",
      feeds: 1,
      minutes: 10,
      meals: ["lunch"],
      sourceUrl: "https://www.valdemarsro.dk/noeddepostej/",
      types: ["Vegetarian", "Rygbrødsmadder"],
      tags: [],
      ageFromMonths: null,
      ageToMonths: null,
      lines: [
        {
          amount: 2,
          unit: "pcs",
          ingredient: "Rugbrød",
          note: "skiver",
        },
        {
          amount: 80,
          unit: "g",
          ingredient: "Plantepostej",
          note: "nøddepostej fra opskriften, eller købt",
        },
        {
          amount: 40,
          unit: "g",
          ingredient: "Syltede rødbeder",
          note: "i skiver",
        },
        {
          amount: 5,
          unit: "g",
          ingredient: "Karse",
          note: "",
        },
        {
          amount: 5,
          unit: "g",
          ingredient: "Smør",
          note: "valgfrit",
        },
      ],
      steps: [
        "Lav nøddepostejen fra opskriften i forvejen, eller brug en færdig plantepostej.",
        "Smør evt. rugbrødet med lidt smør.",
        "Fordel postejen på brødet.",
        "Top med rødbedeskiver og karse.",
      ],
    },
    en: {
      title: "Plantepostej med rødbeder",
      description:
        "Rye bread with a vegetarian nut and mushroom pâté, pickled beetroot and cress.",
      feeds: 1,
      minutes: 10,
      meals: ["lunch"],
      sourceUrl: "https://www.valdemarsro.dk/noeddepostej/",
      types: ["Vegetarian", "Rygbrødsmadder"],
      tags: [],
      ageFromMonths: null,
      ageToMonths: null,
      lines: [
        {
          amount: 2,
          unit: "pcs",
          ingredient: "Rye bread",
          note: "slices",
        },
        {
          amount: 80,
          unit: "g",
          ingredient: "Plant-based pâté",
          note: "nut pâté from the source recipe, or store-bought",
        },
        {
          amount: 40,
          unit: "g",
          ingredient: "Pickled beetroot",
          note: "sliced",
        },
        {
          amount: 5,
          unit: "g",
          ingredient: "Cress",
          note: "",
        },
        {
          amount: 5,
          unit: "g",
          ingredient: "Butter",
          note: "optional",
        },
      ],
      steps: [
        "Make the nut pâté from the source recipe ahead of time, or use a ready-made plant pâté.",
        "Butter the rye bread lightly if you like.",
        "Spread or slice the pâté onto the bread.",
        "Top with beetroot slices and cress.",
      ],
    },
  },
  {
    imageUrl:
      "https://images.arla.com/recordid/EF2BC85B-72BA-4022-B50F10E6EC1CA0DA/marinerede-sild-med-friterede-log.jpg?width=1200&height=630&mode=crop&format=jpg",
    da: {
      title: "Sildemad med æg",
      description:
        "Klassikeren: marinerede sild, kogt æg og rødløg på rugbrød.",
      feeds: 1,
      minutes: 15,
      meals: ["lunch"],
      sourceUrl:
        "https://www.arla.dk/opskrifter/marinerede-sild-med-friterede-log/",
      types: ["Fish", "Rygbrødsmadder"],
      tags: [],
      ageFromMonths: null,
      ageToMonths: null,
      lines: [
        {
          amount: 2,
          unit: "pcs",
          ingredient: "Rugbrød",
          note: "skiver",
        },
        {
          amount: 60,
          unit: "g",
          ingredient: "Marinerede sild",
          note: "",
        },
        {
          amount: 1,
          unit: "pcs",
          ingredient: "Æg",
          note: "hårdkogt",
        },
        {
          amount: 20,
          unit: "g",
          ingredient: "Rødløg",
          note: "finthakket",
        },
        {
          amount: 3,
          unit: "g",
          ingredient: "Purløg",
          note: "",
        },
      ],
      steps: [
        "Kog ægget i 9 minutter, køl det af og skær det i skiver.",
        "Læg sildene på rugbrødet med æggeskiverne.",
        "Drys med rødløg og purløg.",
      ],
    },
    en: {
      title: "Sildemad med æg",
      description:
        "The classic: pickled herring, boiled egg and red onion on rye bread.",
      feeds: 1,
      minutes: 15,
      meals: ["lunch"],
      sourceUrl:
        "https://www.arla.dk/opskrifter/marinerede-sild-med-friterede-log/",
      types: ["Fish", "Rygbrødsmadder"],
      tags: [],
      ageFromMonths: null,
      ageToMonths: null,
      lines: [
        {
          amount: 2,
          unit: "pcs",
          ingredient: "Rye bread",
          note: "slices",
        },
        {
          amount: 60,
          unit: "g",
          ingredient: "Pickled herring",
          note: "",
        },
        {
          amount: 1,
          unit: "pcs",
          ingredient: "Egg",
          note: "hard-boiled",
        },
        {
          amount: 20,
          unit: "g",
          ingredient: "Red onion",
          note: "finely chopped",
        },
        {
          amount: 3,
          unit: "g",
          ingredient: "Chives",
          note: "",
        },
      ],
      steps: [
        "Boil the egg for 9 minutes, cool it and slice it.",
        "Put the herring on the rye bread with the egg slices.",
        "Top with red onion and chives.",
      ],
    },
  },
  {
    imageUrl:
      "https://spisbedre-production-app.imgix.net/images/recipes/rugbrodsmadder-de-luxe_7030.jpg?fit=crop&crop=focalpoint&fp-x=0.45&fp-y=0.65489619283127&fp-z=1.1111111111111",
    da: {
      title: "Æggemad med tomat",
      description:
        "Klassisk rugbrød med skiver af kogt æg, tomat, mayonnaise og karse.",
      feeds: 1,
      minutes: 15,
      meals: ["lunch"],
      sourceUrl: "https://spisbedre.dk/opskrifter/rugbrodsmadder-de-luxe",
      types: ["Vegetarian", "Rygbrødsmadder"],
      tags: [],
      ageFromMonths: null,
      ageToMonths: null,
      lines: [
        {
          amount: 2,
          unit: "pcs",
          ingredient: "Rugbrød",
          note: "skiver",
        },
        {
          amount: 2,
          unit: "pcs",
          ingredient: "Æg",
          note: "hårdkogte",
        },
        {
          amount: 1,
          unit: "pcs",
          ingredient: "Tomat",
          note: "",
        },
        {
          amount: 25,
          unit: "g",
          ingredient: "Mayonnaise",
          note: "",
        },
        {
          amount: 5,
          unit: "g",
          ingredient: "Karse",
          note: "",
        },
        {
          amount: 5,
          unit: "g",
          ingredient: "Smør",
          note: "",
        },
      ],
      steps: [
        "Kog æggene 9-10 minutter, køl dem i koldt vand og pil dem.",
        "Smør rugbrødet.",
        "Skær æg og tomat i skiver, og læg dem på brødet.",
        "Top med en stribe mayonnaise, karse, salt og peber.",
      ],
    },
    en: {
      title: "Æggemad med tomat",
      description:
        "Classic rye bread with sliced boiled egg, tomato, mayonnaise and cress.",
      feeds: 1,
      minutes: 15,
      meals: ["lunch"],
      sourceUrl: "https://spisbedre.dk/opskrifter/rugbrodsmadder-de-luxe",
      types: ["Vegetarian", "Rygbrødsmadder"],
      tags: [],
      ageFromMonths: null,
      ageToMonths: null,
      lines: [
        {
          amount: 2,
          unit: "pcs",
          ingredient: "Rye bread",
          note: "slices",
        },
        {
          amount: 2,
          unit: "pcs",
          ingredient: "Eggs",
          note: "hard-boiled",
        },
        {
          amount: 1,
          unit: "pcs",
          ingredient: "Tomato",
          note: "",
        },
        {
          amount: 25,
          unit: "g",
          ingredient: "Mayonnaise",
          note: "",
        },
        {
          amount: 5,
          unit: "g",
          ingredient: "Cress",
          note: "",
        },
        {
          amount: 5,
          unit: "g",
          ingredient: "Butter",
          note: "",
        },
      ],
      steps: [
        "Boil the eggs for 9-10 minutes, cool them in cold water and peel.",
        "Butter the rye bread.",
        "Slice the eggs and tomato and lay them on the bread.",
        "Add a line of mayonnaise, cress, salt and pepper.",
      ],
    },
  },
  {
    imageUrl:
      "https://madensverden.dk/wp-content/uploads/2020/04/tunmousse-med-citron.jpg",
    da: {
      title: "Tunmousse på rugbrød",
      description:
        "Hurtig tunmousse uden smør med forårsløg, rød peberfrugt og kapers på rugbrød.",
      feeds: 1,
      minutes: 10,
      meals: ["lunch"],
      sourceUrl: "https://madensverden.dk/tunmousse/",
      types: ["Fish", "Rygbrødsmadder"],
      tags: [],
      ageFromMonths: null,
      ageToMonths: null,
      lines: [
        {
          amount: 2,
          unit: "pcs",
          ingredient: "Rugbrød",
          note: "skiver",
        },
        {
          amount: 70,
          unit: "g",
          ingredient: "Tun i vand",
          note: "afdryppet (ca. en halv dåse)",
        },
        {
          amount: 1,
          unit: "pcs",
          ingredient: "Forårsløg",
          note: "",
        },
        {
          amount: 10,
          unit: "g",
          ingredient: "Rød peberfrugt",
          note: "fint hakket",
        },
        {
          amount: 6,
          unit: "g",
          ingredient: "Kapers",
          note: "",
        },
        {
          amount: 10,
          unit: "g",
          ingredient: "Creme fraiche 9%",
          note: "",
        },
        {
          amount: 8,
          unit: "g",
          ingredient: "Mayonnaise",
          note: "",
        },
        {
          amount: 5,
          unit: "ml",
          ingredient: "Citronsaft",
          note: "",
        },
      ],
      steps: [
        "Lad tunen dryppe godt af, og del den med en gaffel.",
        "Hak forårsløg, peberfrugt og kapers fint, og bland med tunen.",
        "Rør creme fraiche, mayo, citron, salt og peber sammen, og vend det i tunen.",
        "Smør på rugbrødet, og drys med det grønne fra forårsløget.",
      ],
    },
    en: {
      title: "Tunmousse på rugbrød",
      description:
        "A quick butter-free tuna mousse with spring onion, red pepper and capers on rye bread.",
      feeds: 1,
      minutes: 10,
      meals: ["lunch"],
      sourceUrl: "https://madensverden.dk/tunmousse/",
      types: ["Fish", "Rygbrødsmadder"],
      tags: [],
      ageFromMonths: null,
      ageToMonths: null,
      lines: [
        {
          amount: 2,
          unit: "pcs",
          ingredient: "Rye bread",
          note: "slices",
        },
        {
          amount: 70,
          unit: "g",
          ingredient: "Tuna in water",
          note: "drained (about half a tin)",
        },
        {
          amount: 1,
          unit: "pcs",
          ingredient: "Spring onion",
          note: "",
        },
        {
          amount: 10,
          unit: "g",
          ingredient: "Red pepper",
          note: "finely diced",
        },
        {
          amount: 6,
          unit: "g",
          ingredient: "Capers",
          note: "",
        },
        {
          amount: 10,
          unit: "g",
          ingredient: "Crème fraîche 9%",
          note: "",
        },
        {
          amount: 8,
          unit: "g",
          ingredient: "Mayonnaise",
          note: "",
        },
        {
          amount: 5,
          unit: "ml",
          ingredient: "Lemon juice",
          note: "",
        },
      ],
      steps: [
        "Drain the tuna well and break it up with a fork.",
        "Chop the spring onion, pepper and capers finely and mix with the tuna.",
        "Stir crème fraîche, mayo, lemon, salt and pepper together, then fold into the tuna.",
        "Spread on the rye bread and top with spring onion greens.",
      ],
    },
  },
  {
    imageUrl:
      "https://ing.dk/sites/mi/files/styles/open_graph_image_16_9/public/2025-01/PUREDANSK-Spreads-Snacks-Pa%CC%8Al%C3%A6lgssalater_Opskrift_H%C3%B8nsesalat_Hesteb%C3%B8nner%5B1%5D.jpg?itok=IDtIHtOP",
    da: {
      title: "Vegetarisk hønsesalat",
      description:
        "Hønsesalat uden kylling med hestebønner, stegte svampe og asparges i cremet dressing på rugbrød.",
      feeds: 1,
      minutes: 20,
      meals: ["lunch"],
      sourceUrl:
        "https://ing.dk/artikel/opskrift-vegetarisk-hoensesalat-med-asparges-svampe-og-hesteboenner",
      types: ["Vegetarian", "Rygbrødsmadder"],
      tags: [],
      ageFromMonths: null,
      ageToMonths: null,
      lines: [
        {
          amount: 2,
          unit: "pcs",
          ingredient: "Rugbrød",
          note: "skiver",
        },
        {
          amount: 80,
          unit: "g",
          ingredient: "Hestebønner",
          note: "kogte (iblødsatte og kogte, eller fra dåse)",
        },
        {
          amount: 50,
          unit: "g",
          ingredient: "Brune champignoner",
          note: "",
        },
        {
          amount: 25,
          unit: "g",
          ingredient: "Hvide asparges",
          note: "på glas",
        },
        {
          amount: 15,
          unit: "g",
          ingredient: "Creme fraiche 38%",
          note: "",
        },
        {
          amount: 8,
          unit: "g",
          ingredient: "Mayonnaise",
          note: "",
        },
        {
          amount: 4,
          unit: "ml",
          ingredient: "Citronsaft",
          note: "",
        },
        {
          amount: 2,
          unit: "ml",
          ingredient: "Sennep",
          note: "",
        },
        {
          amount: 3,
          unit: "g",
          ingredient: "Purløg",
          note: "",
        },
      ],
      steps: [
        "Skær svampene i skiver, og steg dem ved høj varme med salt og peber, til de er møre.",
        "Hak bønnerne groft, og skær aspargesene i små stykker.",
        "Bland creme fraiche, mayo, citron og sennep, og vend bønner, asparges, svampe og purløg i.",
        "Lad salaten trække lidt på køl, og fordel den på rugbrødet.",
      ],
    },
    en: {
      title: "Vegetarisk hønsesalat",
      description:
        "A chicken-free 'hønsesalat' of fava beans, fried mushrooms and asparagus in a creamy dressing, on rye bread.",
      feeds: 1,
      minutes: 20,
      meals: ["lunch"],
      sourceUrl:
        "https://ing.dk/artikel/opskrift-vegetarisk-hoensesalat-med-asparges-svampe-og-hesteboenner",
      types: ["Vegetarian", "Rygbrødsmadder"],
      tags: [],
      ageFromMonths: null,
      ageToMonths: null,
      lines: [
        {
          amount: 2,
          unit: "pcs",
          ingredient: "Rye bread",
          note: "slices",
        },
        {
          amount: 80,
          unit: "g",
          ingredient: "Fava beans",
          note: "cooked (soak and boil dried, or tinned)",
        },
        {
          amount: 50,
          unit: "g",
          ingredient: "Brown mushrooms",
          note: "",
        },
        {
          amount: 25,
          unit: "g",
          ingredient: "White asparagus",
          note: "from a jar",
        },
        {
          amount: 15,
          unit: "g",
          ingredient: "Crème fraîche 38%",
          note: "",
        },
        {
          amount: 8,
          unit: "g",
          ingredient: "Mayonnaise",
          note: "",
        },
        {
          amount: 4,
          unit: "ml",
          ingredient: "Lemon juice",
          note: "",
        },
        {
          amount: 2,
          unit: "ml",
          ingredient: "Mustard",
          note: "",
        },
        {
          amount: 3,
          unit: "g",
          ingredient: "Chives",
          note: "",
        },
      ],
      steps: [
        "Slice the mushrooms and fry them on high heat with salt and pepper until soft.",
        "Roughly chop the beans and cut the asparagus into short pieces.",
        "Mix crème fraîche, mayo, lemon and mustard, then fold in beans, asparagus, mushrooms and chives.",
        "Chill briefly if you have time, then pile onto the rye bread.",
      ],
    },
  },
  {
    imageUrl:
      "https://mummum.dk/wp-content/uploads/2021/03/IMG_34464tg-scaled.jpg",
    da: {
      title: "Laks med rygeost",
      description:
        "Ristet rugbrød med laksesalat af røget laks, rygeost, creme fraiche, rødløg og purløg samt radiser.",
      feeds: 1,
      minutes: 15,
      meals: ["lunch"],
      sourceUrl: "https://mummum.dk/laksesalat-med-rygeost/",
      types: ["Fish", "Rygbrødsmadder"],
      tags: [],
      ageFromMonths: null,
      ageToMonths: null,
      lines: [
        {
          amount: 2,
          unit: "pcs",
          ingredient: "Rugbrød",
          note: "skiver",
        },
        {
          amount: 60,
          unit: "g",
          ingredient: "Røget laks",
          note: "",
        },
        {
          amount: 25,
          unit: "g",
          ingredient: "Rygeost",
          note: "",
        },
        {
          amount: 25,
          unit: "g",
          ingredient: "Creme fraiche",
          note: "",
        },
        {
          amount: 20,
          unit: "g",
          ingredient: "Rødløg",
          note: "finthakket",
        },
        {
          amount: 5,
          unit: "g",
          ingredient: "Purløg",
          note: "",
        },
        {
          amount: 3,
          unit: "pcs",
          ingredient: "Radiser",
          note: "i skiver",
        },
        {
          amount: 1,
          unit: "g",
          ingredient: "Peber",
          note: "",
        },
      ],
      steps: [
        "Hak rødløg og purløg fint, og skær laksen i tern.",
        "Bland rygeost, creme fraiche, laks, løg, purløg og peber, og stil det kort på køl.",
        "Rist rugbrødet sprødt.",
        "Fordel laksesalaten på brødet, og top med radiser og lidt ekstra purløg.",
      ],
    },
    en: {
      title: "Laks med rygeost",
      description:
        "Toasted rye bread with a smoked salmon salad of rygeost, crème fraîche, red onion and chives, plus radishes.",
      feeds: 1,
      minutes: 15,
      meals: ["lunch"],
      sourceUrl: "https://mummum.dk/laksesalat-med-rygeost/",
      types: ["Fish", "Rygbrødsmadder"],
      tags: [],
      ageFromMonths: null,
      ageToMonths: null,
      lines: [
        {
          amount: 2,
          unit: "pcs",
          ingredient: "Rye bread",
          note: "slices",
        },
        {
          amount: 60,
          unit: "g",
          ingredient: "Smoked salmon",
          note: "",
        },
        {
          amount: 25,
          unit: "g",
          ingredient: "Rygeost (smoked fresh cheese)",
          note: "",
        },
        {
          amount: 25,
          unit: "g",
          ingredient: "Crème fraîche",
          note: "",
        },
        {
          amount: 20,
          unit: "g",
          ingredient: "Red onion",
          note: "finely chopped",
        },
        {
          amount: 5,
          unit: "g",
          ingredient: "Chives",
          note: "",
        },
        {
          amount: 3,
          unit: "pcs",
          ingredient: "Radishes",
          note: "sliced",
        },
        {
          amount: 1,
          unit: "g",
          ingredient: "Pepper",
          note: "",
        },
      ],
      steps: [
        "Finely chop the red onion and chives, and dice the salmon.",
        "Mix rygeost, crème fraîche, salmon, onion, chives and pepper; chill a few minutes.",
        "Toast the rye bread until crisp.",
        "Spread the salmon salad on the bread and top with radishes and extra chives.",
      ],
    },
  },
  {
    imageUrl:
      "https://mummum.dk/wp-content/uploads/2020/05/39B017C5-0DED-400C-8CB4-6C2625A44308-860x645.jpg",
    da: {
      title: "Avocado med æg",
      description:
        "Ristet rugbrød med moset avocado, tomat og blødkogt æg med flydende blomme.",
      feeds: 1,
      minutes: 15,
      meals: ["lunch"],
      sourceUrl: "https://mummum.dk/avocadomad-med-bloedkogt-aeg/",
      types: ["Vegetarian", "Rygbrødsmadder"],
      tags: [],
      ageFromMonths: null,
      ageToMonths: null,
      lines: [
        {
          amount: 2,
          unit: "pcs",
          ingredient: "Rugbrød",
          note: "skiver",
        },
        {
          amount: 1,
          unit: "pcs",
          ingredient: "Avocado",
          note: "",
        },
        {
          amount: 2,
          unit: "pcs",
          ingredient: "Æg",
          note: "",
        },
        {
          amount: 1,
          unit: "pcs",
          ingredient: "Tomat",
          note: "",
        },
        {
          amount: 2,
          unit: "g",
          ingredient: "Persille eller timian",
          note: "",
        },
      ],
      steps: [
        "Læg æggene i kogende vand, og kog dem 6 minutter.",
        "Rist imens rugbrødet.",
        "Mos eller skær avocadoen ud på brødet, og læg tomatskiver ovenpå.",
        "Pil æggene, flæk dem ovenpå, og krydr med salt, peber og krydderurter.",
      ],
    },
    en: {
      title: "Avocado med æg",
      description:
        "Toasted rye bread with mashed avocado, tomato and a soft-boiled egg with a runny yolk.",
      feeds: 1,
      minutes: 15,
      meals: ["lunch"],
      sourceUrl: "https://mummum.dk/avocadomad-med-bloedkogt-aeg/",
      types: ["Vegetarian", "Rygbrødsmadder"],
      tags: [],
      ageFromMonths: null,
      ageToMonths: null,
      lines: [
        {
          amount: 2,
          unit: "pcs",
          ingredient: "Rye bread",
          note: "slices",
        },
        {
          amount: 1,
          unit: "pcs",
          ingredient: "Avocado",
          note: "",
        },
        {
          amount: 2,
          unit: "pcs",
          ingredient: "Eggs",
          note: "",
        },
        {
          amount: 1,
          unit: "pcs",
          ingredient: "Tomato",
          note: "",
        },
        {
          amount: 2,
          unit: "g",
          ingredient: "Parsley or thyme",
          note: "",
        },
      ],
      steps: [
        "Lower the eggs into boiling water and cook for 6 minutes.",
        "Toast the rye bread meanwhile.",
        "Mash or slice the avocado onto the bread and add tomato slices.",
        "Peel the eggs, split them open on top, and season with salt, pepper and herbs.",
      ],
    },
  },
];
