type MessageFiles = { parts: unknown; attachments: unknown };

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

/** Read persisted attachment/artifact shapes, never arbitrary URLs in model text. */
export function collectChatFileReferences(messages: MessageFiles[]) {
  const uploads = new Set<string>();
  const generated = new Set<string>();
  const documents = new Set<string>();
  for (const message of messages) {
    for (const value of Array.isArray(message.parts) ? message.parts : []) {
      const part = record(value);
      if (part?.type === "file" && typeof part.url === "string") {
        uploads.add(part.url);
      }
      if (part?.type === "data-delivered-file") {
        const data = record(part.data);
        if (typeof data?.url === "string") {
          generated.add(data.url);
        }
      }
      if (
        part?.type === "tool-createDocument" &&
        part.state === "output-available"
      ) {
        const output = record(part.output);
        if (typeof output?.id === "string") {
          documents.add(output.id);
        }
      }
    }
    for (const value of Array.isArray(message.attachments)
      ? message.attachments
      : []) {
      const attachment = record(value);
      if (typeof attachment?.url === "string") {
        uploads.add(attachment.url);
      }
    }
  }
  return {
    documents: [...documents],
    generated: [...generated],
    uploads: [...uploads],
  };
}
