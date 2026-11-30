-- Anna A's login is removed (her sessions, passkeys and kitchen membership go with it; what she made stays in the kitchen).
-- Anna K (login annak) joins Jacob's kitchen at startup, so the kitchen gets her name.
DELETE FROM "users" WHERE "username" = 'annaa';--> statement-breakpoint
UPDATE "kitchens" SET "name" = 'Anna K and Jacob''s kitchen' WHERE "name" = 'Anna A and Jacob''s kitchen';
