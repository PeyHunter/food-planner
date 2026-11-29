CREATE TABLE "usual_breakfasts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kitchen_id" uuid NOT NULL,
	"user_id" uuid,
	"child_id" uuid,
	"position" integer NOT NULL,
	"ingredient_id" uuid NOT NULL,
	"amount" double precision NOT NULL,
	"unit" text NOT NULL,
	CONSTRAINT "usual_breakfasts_one_person" CHECK (("usual_breakfasts"."user_id" is null) <> ("usual_breakfasts"."child_id" is null)),
	CONSTRAINT "usual_breakfasts_amount" CHECK ("usual_breakfasts"."amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "usual_breakfasts" ADD CONSTRAINT "usual_breakfasts_kitchen_id_kitchens_id_fk" FOREIGN KEY ("kitchen_id") REFERENCES "public"."kitchens"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usual_breakfasts" ADD CONSTRAINT "usual_breakfasts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usual_breakfasts" ADD CONSTRAINT "usual_breakfasts_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "public"."children"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usual_breakfasts" ADD CONSTRAINT "usual_breakfasts_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "usual_breakfasts_kitchen" ON "usual_breakfasts" USING btree ("kitchen_id");