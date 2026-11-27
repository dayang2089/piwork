import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import postgres from "postgres";
import { deleteStoredFile, readLocalFile } from "../../../lib/ai/file-store";
import { createPrivateFileStore } from "../../../lib/ai/private-file-store";
import { deleteChatWithFiles } from "../../../lib/db/chat-deletion-queries";
import { registerLibraryFile } from "../../../lib/db/library-queries";
import { saveDocument, saveMessages } from "../../../lib/db/queries";

const sql = postgres(process.env.POSTGRES_URL ?? "", { max: 1 });
const dbTest = process.env.POSTGRES_URL ? test : test.skip;
const owner = crypto.randomUUID();
const other = crypto.randomUUID();
let directory = "";
const previousDir = process.env.UPLOAD_DIR;

test.before(async () => {
  if (!process.env.POSTGRES_URL) {
    return;
  }
  directory = await mkdtemp(path.join(tmpdir(), "piwork-delete-files-"));
  process.env.UPLOAD_DIR = directory;
  await sql`INSERT INTO "User" (id, email) VALUES (${owner}, ${`delete-${owner}@test.local`}), (${other}, ${`delete-${other}@test.local`})`;
});

test.after(async () => {
  if (!process.env.POSTGRES_URL) {
    return;
  }
  await sql`DELETE FROM "Suggestion" WHERE "userId" IN (${owner}, ${other})`;
  await sql`DELETE FROM "LibraryItem" WHERE "userId" IN (${owner}, ${other})`;
  await sql`DELETE FROM "Document" WHERE "userId" IN (${owner}, ${other})`;
  await sql`DELETE FROM "Message_v2" WHERE "chatId" IN (SELECT id FROM "Chat" WHERE "userId" IN (${owner}, ${other}))`;
  await sql`DELETE FROM "Chat" WHERE "userId" IN (${owner}, ${other})`;
  await sql`DELETE FROM "User" WHERE id IN (${owner}, ${other})`;
  await sql.end();
  await rm(directory, { force: true, recursive: true });
  if (previousDir === undefined) {
    delete process.env.UPLOAD_DIR;
  } else {
    process.env.UPLOAD_DIR = previousDir;
  }
});

async function createChat(id = crypto.randomUUID()) {
  await sql`INSERT INTO "Chat" (id, "userId", title, "createdAt") VALUES (${id}, ${owner}, 'Delete test', NOW())`;
  return id;
}

async function upload(originChatId: string | null, userId = owner) {
  const file = await createPrivateFileStore()({
    content: new TextEncoder().encode("retained or deleted"),
    contentType: "text/plain",
    filename: "report.txt",
    operationKey: crypto.randomUUID(),
  });
  const item = await registerLibraryFile({
    file,
    originChatId,
    size: 19,
    source: "upload",
    userId,
  });
  return { file, item };
}

function addMessage(chatId: string, parts: unknown[]) {
  return saveMessages({
    messages: [
      {
        attachments: [],
        chatId,
        createdAt: new Date(),
        id: crypto.randomUUID(),
        parts,
        role: "user",
        userId: owner,
      },
    ],
  });
}

dbTest(
  "unchecked deletion retains uploaded bytes, catalog entries, and document versions",
  async () => {
    const id = await createChat();
    const { file, item } = await upload(id);
    const docId = crypto.randomUUID();
    await saveDocument({
      content: "hello",
      id: docId,
      kind: "text",
      title: "Note",
      userId: owner,
    });
    await addMessage(id, [
      { type: "file", url: file.url },
      {
        output: { id: docId },
        state: "output-available",
        type: "tool-createDocument",
      },
    ]);
    const deleted = await deleteChatWithFiles({ id });
    assert.equal(deleted.chat?.id, id);
    assert.deepEqual(deleted.fileUrls, []);
    assert.equal(
      (
        await sql`SELECT id FROM "LibraryItem" WHERE id IN (${item.id}, ${docId})`
      ).length,
      2
    );
    assert.equal(
      (await sql`SELECT id FROM "Document" WHERE id = ${docId}`).length,
      1
    );
    assert.ok(await readLocalFile(file.pathname));
    assert.equal(
      (await sql`SELECT id FROM "Message_v2" WHERE "chatId" = ${id}`).length,
      0
    );
  }
);

dbTest(
  "checked deletion includes initial uploads created before Chat and physically removes local bytes",
  async () => {
    const id = crypto.randomUUID();
    const { file, item } = await upload(id);
    await createChat(id);
    await addMessage(id, [{ type: "file", url: file.url }]);
    const deleted = await deleteChatWithFiles({ deleteFiles: true, id });
    assert.deepEqual(deleted.fileUrls, [file.url]);
    assert.equal(
      (await sql`SELECT id FROM "LibraryItem" WHERE id = ${item.id}`).length,
      0
    );
    await Promise.all(deleted.fileUrls.map(deleteStoredFile));
    assert.equal(await readLocalFile(file.pathname), null);
    await deleteStoredFile(file.url);
    await assert.rejects(deleteStoredFile("/api/files/../outside"));
    await assert.rejects(deleteStoredFile("https://example.com/report.txt"));
  }
);

dbTest(
  "existing library uploads, historical ambiguous uploads, and another owner's files are kept",
  async () => {
    const id = await createChat();
    const existing = await upload(null);
    const foreign = await upload(id, other);
    await addMessage(id, [
      { type: "file", url: existing.file.url },
      { type: "file", url: foreign.file.url },
    ]);
    const deleted = await deleteChatWithFiles({ deleteFiles: true, id });
    assert.deepEqual(deleted.fileUrls, []);
    assert.equal(
      (
        await sql`SELECT id FROM "LibraryItem" WHERE id IN (${existing.item.id}, ${foreign.item.id})`
      ).length,
      2
    );
  }
);

dbTest(
  "files referenced by other chats or catalog owners remain available",
  async () => {
    const id = await createChat();
    const secondId = await createChat();
    const referenced = await upload(id);
    const shared = await upload(id);
    await registerLibraryFile({
      file: shared.file,
      size: 19,
      source: "upload",
      userId: other,
    });
    await addMessage(secondId, [
      { text: `Download: ${referenced.file.url}`, type: "text" },
    ]);
    const deleted = await deleteChatWithFiles({ deleteFiles: true, id });
    assert.deepEqual(deleted.fileUrls, []);
    assert.equal(
      (
        await sql`SELECT id FROM "LibraryItem" WHERE id IN (${referenced.item.id}, ${shared.item.id})`
      ).length,
      2
    );
    assert.ok(await readLocalFile(referenced.file.pathname));
  }
);

dbTest(
  "historical delivered files and created document versions/suggestions are deleted",
  async () => {
    const id = await createChat();
    const { file } = await upload(null);
    await sql`UPDATE "LibraryItem" SET source = 'ai' WHERE url = ${file.url}`;
    const docId = crypto.randomUUID();
    await saveDocument({
      content: "one",
      id: docId,
      kind: "text",
      title: "Generated",
      userId: owner,
    });
    const [version] =
      await sql`SELECT "createdAt" FROM "Document" WHERE id = ${docId}`;
    await sql`INSERT INTO "Suggestion" (id, "documentId", "documentCreatedAt", "originalText", "suggestedText", "userId", "createdAt") VALUES (${crypto.randomUUID()}, ${docId}, ${version.createdAt}, 'one', 'two', ${owner}, NOW())`;
    await sql`INSERT INTO "Document" (id, "createdAt", title, content, "userId") VALUES (${docId}, NOW() + INTERVAL '1 second', 'Generated', 'two', ${owner})`;
    await addMessage(id, [
      { data: { url: file.url }, type: "data-delivered-file" },
      {
        output: { id: docId },
        state: "output-available",
        type: "tool-createDocument",
      },
    ]);
    const deleted = await deleteChatWithFiles({ deleteFiles: true, id });
    assert.deepEqual(deleted.fileUrls, [file.url]);
    assert.equal(
      (await sql`SELECT id FROM "Document" WHERE id = ${docId}`).length,
      0
    );
    assert.equal(
      (await sql`SELECT id FROM "Suggestion" WHERE "documentId" = ${docId}`)
        .length,
      0
    );
    assert.equal(
      (await sql`SELECT id FROM "LibraryItem" WHERE "documentId" = ${docId}`)
        .length,
      0
    );
  }
);

dbTest(
  "database failures roll back both chat and file catalog removals",
  async () => {
    const id = await createChat();
    const { item } = await upload(id);
    const blocker = `delete_test_${id.replaceAll("-", "")}`;
    await sql`CREATE TABLE ${sql(blocker)} ("chatId" uuid REFERENCES "Chat"(id))`;
    try {
      await sql`INSERT INTO ${sql(blocker)} VALUES (${id})`;
      await assert.rejects(deleteChatWithFiles({ deleteFiles: true, id }));
      assert.equal(
        (await sql`SELECT id FROM "Chat" WHERE id = ${id}`).length,
        1
      );
      assert.equal(
        (await sql`SELECT id FROM "LibraryItem" WHERE id = ${item.id}`).length,
        1
      );
    } finally {
      await sql`DROP TABLE ${sql(blocker)}`;
    }
  }
);
