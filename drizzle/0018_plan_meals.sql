CREATE TABLE "child_meals" (
	"child_id" uuid NOT NULL,
	"date" date NOT NULL,
	"meal" text NOT NULL,
	"kind" text NOT NULL,
	"recipe_id" uuid,
	"from_freezer" boolean DEFAULT false NOT NULL,
	CONSTRAINT "child_meals_child_id_date_meal_pk" PRIMARY KEY("child_id","date","meal"),
	CONSTRAINT "child_meals_meal" CHECK ("child_meals"."meal" in ('breakfast','lunch','dinner'))
);
--> statement-breakpoint
CREATE TABLE "plan_items" (
	"kitchen_id" uuid NOT NULL,
	"date" date NOT NULL,
	"meal" text NOT NULL,
	"position" integer NOT NULL,
	"recipe_id" uuid NOT NULL,
	"portions" double precision,
	CONSTRAINT "plan_items_kitchen_id_date_meal_position_pk" PRIMARY KEY("kitchen_id","date","meal","position"),
	CONSTRAINT "plan_items_meal" CHECK ("plan_items"."meal" in ('breakfast','lunch','dinner'))
);
--> statement-breakpoint
CREATE TABLE "plan_meals" (
	"kitchen_id" uuid NOT NULL,
	"date" date NOT NULL,
	"meal" text NOT NULL,
	"people" integer DEFAULT 2 NOT NULL,
	"recipe_id" uuid,
	"from_freezer" boolean DEFAULT false NOT NULL,
	"away_kind" text,
	"away_note" text DEFAULT '' NOT NULL,
	"leftover_portions" integer,
	CONSTRAINT "plan_meals_kitchen_id_date_meal_pk" PRIMARY KEY("kitchen_id","date","meal"),
	CONSTRAINT "plan_meals_meal" CHECK ("plan_meals"."meal" in ('breakfast','lunch','dinner')),
	CONSTRAINT "plan_meals_people" CHECK ("plan_meals"."people" between 1 and 50),
	CONSTRAINT "plan_meals_leftover_portions" CHECK ("plan_meals"."leftover_portions" >= 1)
);
--> statement-breakpoint
ALTER TABLE "child_meals" ADD CONSTRAINT "child_meals_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "public"."children"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "child_meals" ADD CONSTRAINT "child_meals_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_items" ADD CONSTRAINT "plan_items_kitchen_id_kitchens_id_fk" FOREIGN KEY ("kitchen_id") REFERENCES "public"."kitchens"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_items" ADD CONSTRAINT "plan_items_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_meals" ADD CONSTRAINT "plan_meals_kitchen_id_kitchens_id_fk" FOREIGN KEY ("kitchen_id") REFERENCES "public"."kitchens"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_meals" ADD CONSTRAINT "plan_meals_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- Every day so far is its dinner. Drizzle runs all pending migrations in one transaction, so copy and drop land together.
INSERT INTO "plan_meals" ("kitchen_id", "date", "meal", "people", "recipe_id", "from_freezer", "away_kind", "away_note")
SELECT "kitchen_id", "date", 'dinner', "people", "dinner_recipe_id", "from_freezer", "away_kind", "away_note" FROM "plan_days";--> statement-breakpoint
INSERT INTO "plan_items" ("kitchen_id", "date", "meal", "position", "recipe_id")
SELECT "kitchen_id", "date", 'dinner', "position", "recipe_id" FROM "plan_sides";--> statement-breakpoint
INSERT INTO "child_meals" ("child_id", "date", "meal", "kind", "recipe_id", "from_freezer")
SELECT "child_id", "date", 'dinner', "kind", "recipe_id", "from_freezer" FROM "child_days";--> statement-breakpoint
DROP TABLE "child_days";--> statement-breakpoint
DROP TABLE "plan_days";--> statement-breakpoint
DROP TABLE "plan_sides";
