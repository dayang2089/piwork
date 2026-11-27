import "server-only";

import { and, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { collectChatFileReferences } from "@/lib/documents/chat-file-references";
import { ChatbotError } from "@/lib/errors";
import { getDb } from "./client";
import {
  chat,
  document,
  libraryItem,
  message,
  suggestion,
  vote,
} from "./schema";

const db = getDb();

/** Chat and catalog/document removals commit together. The caller cleans stored bytes. */
export async function deleteChatWithFiles({
  id,
  deleteFiles = false,
}: {
  id: string;
  deleteFiles?: boolean;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [ownedChat] = await tx
        .select()
        .from(chat)
        .where(eq(chat.id, id))
        .for("update");
      const fileUrls: string[] = [];
      if (!ownedChat) {
        return { chat: undefined, fileUrls };
      }
      if (deleteFiles) {
        const messages = await tx
          .select({ attachments: message.attachments, parts: message.parts })
          .from(message)
          .where(eq(message.chatId, id));
        const refs = collectChatFileReferences(messages);
        const candidates = await tx
          .select()
          .from(libraryItem)
          .where(
            and(
              eq(libraryItem.userId, ownedChat.userId),
              eq(libraryItem.kind, "file"),
              or(
                eq(libraryItem.originChatId, id),
                // Historical generated artifacts have persisted evidence of creation.
                and(
                  isNull(libraryItem.originChatId),
                  eq(libraryItem.source, "ai"),
                  inArray(libraryItem.url, refs.generated)
                ),
                and(
                  eq(libraryItem.source, "ai"),
                  inArray(libraryItem.documentId, refs.documents)
                )
              )
            )
          )
          .for("update");
        for (const item of candidates) {
          const reference = item.url ?? item.documentId;
          if (!reference) {
            continue;
          }
          // Conservative matching also protects legacy parts and links in prose.
          // biome-ignore lint/performance/noAwaitInLoops: verify each candidate before removal
          const [usedElsewhere] = await tx
            .select({ id: message.id })
            .from(message)
            .where(
              and(
                ne(message.chatId, id),
                sql`(strpos(${message.parts}::text, ${reference}) > 0 or strpos(${message.attachments}::text, ${reference}) > 0)`
              )
            )
            .limit(1);
          const [otherOwner] = await tx
            .select({ id: libraryItem.id })
            .from(libraryItem)
            .where(
              and(
                ne(libraryItem.id, item.id),
                item.url
                  ? eq(libraryItem.url, reference)
                  : eq(libraryItem.documentId, reference)
              )
            )
            .limit(1);
          if (usedElsewhere || otherOwner) {
            continue;
          }
          await tx.delete(libraryItem).where(eq(libraryItem.id, item.id));
          if (item.documentId) {
            await tx
              .delete(suggestion)
              .where(
                and(
                  eq(suggestion.documentId, item.documentId),
                  eq(suggestion.userId, ownedChat.userId)
                )
              );
            await tx
              .delete(document)
              .where(
                and(
                  eq(document.id, item.documentId),
                  eq(document.userId, ownedChat.userId)
                )
              );
          }
          if (item.url) {
            fileUrls.push(item.url);
          }
        }
      }
      await tx.delete(vote).where(eq(vote.chatId, id));
      await tx.delete(message).where(eq(message.chatId, id));
      const [deleted] = await tx
        .delete(chat)
        .where(eq(chat.id, id))
        .returning();
      return { chat: deleted, fileUrls };
    });
  } catch (error) {
    throw new ChatbotError("bad_request:database", { cause: error });
  }
}
