ALTER TABLE "LibraryItem" ADD COLUMN "originChatId" uuid;
--> statement-breakpoint
CREATE INDEX "LibraryItem_user_originChat_idx" ON "LibraryItem" ("userId", "originChatId");
