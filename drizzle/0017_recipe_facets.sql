CREATE TABLE "hidden_categories" (
	"kitchen_id" uuid NOT NULL,
	"category" text NOT NULL,
	CONSTRAINT "hidden_categories_kitchen_id_category_pk" PRIMARY KEY("kitchen_id","category")
);
--> statement-breakpoint
CREATE TABLE "kitchen_seeds" (
	"kitchen_id" uuid NOT NULL,
	"seed" text NOT NULL,
	CONSTRAINT "kitchen_seeds_kitchen_id_seed_pk" PRIMARY KEY("kitchen_id","seed")
);
--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "meals" text[] DEFAULT '{dinner}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "source_url" text;--> statement-breakpoint
ALTER TABLE "hidden_categories" ADD CONSTRAINT "hidden_categories_kitchen_id_kitchens_id_fk" FOREIGN KEY ("kitchen_id") REFERENCES "public"."kitchens"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kitchen_seeds" ADD CONSTRAINT "kitchen_seeds_kitchen_id_kitchens_id_fk" FOREIGN KEY ("kitchen_id") REFERENCES "public"."kitchens"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_meals_valid" CHECK (cardinality("recipes"."meals") > 0 and "recipes"."meals" <@ array['breakfast','lunch','dinner']::text[]);--> statement-breakpoint
-- The age range alone marks baby food now. "for Runi" recipes without a range get 6 to 36 months, then the tag goes.
UPDATE "recipes" SET "age_from_months" = 6, "age_to_months" = 36
WHERE "age_from_months" IS NULL AND "age_to_months" IS NULL
  AND EXISTS (SELECT 1 FROM "recipe_tags" t WHERE t."recipe_id" = "recipes"."id" AND t."tag" = 'for Runi');--> statement-breakpoint
DELETE FROM "recipe_tags" WHERE "tag" = 'for Runi';
