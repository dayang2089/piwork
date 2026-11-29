import assert from "node:assert/strict";
import test from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { DataStreamProvider } from "@/components/chat/data-stream-provider";
import {
  MessageReasoning,
  type ReasoningPartWithTiming,
} from "@/components/chat/message-reasoning";
import zh from "@/i18n/messages/zh.json";

function renderReasoning(
  parts: ReasoningPartWithTiming[],
  isStreaming = false
) {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="zh" messages={zh} timeZone="Asia/Shanghai">
      <DataStreamProvider>
        <MessageReasoning
          isStreaming={isStreaming}
          messageId="test-message"
          parts={parts}
        />
      </DataStreamProvider>
    </NextIntlClientProvider>
  );
}

test("completed reasoning totals match the individual step durations", () => {
  const html = renderReasoning([
    { durationMs: 7000, state: "done", text: "First step", type: "reasoning" },
    { durationMs: 400, state: "done", text: "Second step", type: "reasoning" },
  ]);
  assert.ok(html.includes("思考了 7.4s"));
  assert.ok(!html.includes("思考中"));
});

test("stale streaming parts cannot keep a completed message thinking", () => {
  const html = renderReasoning([
    { state: "streaming", text: "Image generated", type: "reasoning" },
  ]);
  assert.ok(!html.includes("思考中"));
  assert.ok(!html.includes("animate-pulse"));
  assert.ok(!html.includes("0.0s"));
});

test("an actively streaming message still shows live reasoning", () => {
  const html = renderReasoning(
    [{ state: "streaming", text: "Working", type: "reasoning" }],
    true
  );
  assert.ok(html.includes("思考中"));
  assert.ok(html.includes("animate-pulse"));
});

test("persisted duration finalizes a stale part even while the run continues", () => {
  const html = renderReasoning(
    [{ durationMs: 934, state: "streaming", text: "Done", type: "reasoning" }],
    true
  );
  assert.ok(html.includes("思考了 0.9s"));
  assert.ok(!html.includes("思考中"));
});
