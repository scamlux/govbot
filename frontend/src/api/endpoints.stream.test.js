import { afterEach, describe, expect, it, vi } from "vitest";

const { refreshAccessToken } = vi.hoisted(() => ({
  refreshAccessToken: vi.fn(),
}));

vi.mock("./client", () => ({
  default: {},
  API_BASE_URL: "http://t/api",
  tokenStore: { getAccess: () => "tok" },
  refreshAccessToken,
}));

import { streamGuestMessage, streamMessage } from "./endpoints";

/** Build a Response-like object whose body streams the given strings as separate reads. */
function sseResponse(chunks) {
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
  return { ok: true, status: 200, body };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("streamMessage", () => {
  it("parses SSE frames split across reads and assembles the result", async () => {
    // The frame separator "\n\n" of the first delta arrives in the NEXT read —
    // exercises the internal buffer, not just whole-frame parsing.
    const fetchMock = vi.fn().mockResolvedValue(
      sseResponse([
        'event: meta\ndata: {"user_message_id": 7}\n\n',
        'data: {"delta": "Hel',
        'lo"}\n\ndata: {"delta": ", world"}\n\n',
        'event: sources\ndata: {"sources": [{"type": "kb", "title": "Doc"}]}\n\n',
        'event: done\ndata: {"assistant_message_id": 42, "content": "Hello, world"}\n\n',
      ])
    );
    vi.stubGlobal("fetch", fetchMock);

    const onDelta = vi.fn();
    const onMeta = vi.fn();
    const onSources = vi.fn();
    const result = await streamMessage(3, "hi", "en", { onDelta, onMeta, onSources });

    expect(fetchMock).toHaveBeenCalledWith(
      "http://t/api/conversations/3/messages/stream/",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: "Bearer tok" }),
      })
    );
    expect(onMeta).toHaveBeenCalledWith({ user_message_id: 7 });
    expect(onDelta.mock.calls.map(([d]) => d)).toEqual(["Hello", ", world"]);
    expect(onSources).toHaveBeenCalledWith([{ type: "kb", title: "Doc" }]);
    expect(result).toEqual({
      assistantMessageId: 42,
      content: "Hello, world",
      sources: [{ type: "kb", title: "Doc" }],
      language: null, // meta frame here carries no language
      degraded: false,
      degradedReason: null,
    });
  });

  it("surfaces the degraded status frame (#1)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        sseResponse([
          'data: {"delta": "Katalog"}\n\n',
          'event: status\ndata: {"degraded": true, "reason": "llm_unavailable"}\n\n',
          'event: done\ndata: {"assistant_message_id": 9, "content": "Katalog"}\n\n',
        ])
      )
    );
    const onStatus = vi.fn();
    const result = await streamMessage(3, "q", "uz", { onStatus });
    expect(onStatus).toHaveBeenCalledWith({ degraded: true, reason: "llm_unavailable" });
    expect(result.degraded).toBe(true);
    expect(result.degradedReason).toBe("llm_unavailable");
    expect(result.content).toBe("Katalog");
  });

  it("reports the reply language from the meta frame (A7)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        sseResponse([
          'event: meta\ndata: {"user_message_id": 1, "language": "en"}\n\n',
          'event: done\ndata: {"assistant_message_id": 2, "content": "ok"}\n\n',
        ])
      )
    );
    const result = await streamMessage(3, "How do I get a visa?", "uz", { plain: true });
    expect(result.language).toBe("en");
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body).toEqual({ content: "How do I get a visa?", language: "uz", plain: true });
  });

  it("passes an AbortSignal through so the UI can stop a reply (R5)", async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn().mockRejectedValue(Object.assign(new Error("aborted"), { name: "AbortError" }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(streamMessage(3, "hi", "en", { signal: controller.signal })).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(fetchMock.mock.calls[0][1].signal).toBe(controller.signal);
  });

  it("refreshes the access token on 401 and retries once", async () => {
    refreshAccessToken.mockResolvedValue("fresh");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 401, body: null })
      .mockResolvedValueOnce(
        sseResponse(['event: done\ndata: {"assistant_message_id": 1, "content": "ok"}\n\n'])
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await streamMessage(3, "hi", "en");

    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer fresh");
    expect(result).toMatchObject({ assistantMessageId: 1, content: "ok", sources: [], language: null });
  });
});

describe("streamGuestMessage (B1)", () => {
  it("posts content + history without an Authorization header", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      sseResponse([
        'event: meta\ndata: {"guest": true, "language": "ru"}\n\n',
        'data: {"delta": "Привет"}\n\n',
        'event: done\ndata: {"assistant_message_id": null, "content": "Привет"}\n\n',
      ])
    );
    vi.stubGlobal("fetch", fetchMock);
    const history = [{ role: "user", content: "a" }, { role: "assistant", content: "b" }];
    const result = await streamGuestMessage("Как получить визу?", "ru", { history });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/chat\/guest\/stream\/$/);
    expect(init.headers.Authorization).toBeUndefined();
    expect(JSON.parse(init.body).history).toEqual(history);
    expect(result).toMatchObject({ content: "Привет", language: "ru", assistantMessageId: null });
  });

  it("surfaces the HTTP status (e.g. 429 rate limit) on failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 429, body: null }));
    await expect(streamGuestMessage("hi", "en")).rejects.toMatchObject({ status: 429 });
  });
});

describe("QA-12 — an interrupted stream is not a complete answer", () => {
  it("rejects with the partial text when the body ends before `done`", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(sseResponse(['data: {"delta": "Pasport "}\n\n', 'data: {"delta": "uchun"}\n\n']))
    );
    await expect(streamMessage(3, "hi", "uz")).rejects.toMatchObject({
      code: "stream_interrupted",
      partial: "Pasport uchun",
    });
  });

  it("skips a malformed frame instead of throwing the whole answer away", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        sseResponse([
          'data: {"delta": "Ha"}\n\n',
          "data: {not json\n\n",
          'event: done\ndata: {"assistant_message_id": 5, "content": "Ha"}\n\n',
        ])
      )
    );
    await expect(streamMessage(3, "hi", "uz")).resolves.toMatchObject({ assistantMessageId: 5, content: "Ha" });
  });

  it("parses a final `done` frame that arrives without the trailing blank line", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        sseResponse(['data: {"delta": "Ok"}\n\n', 'event: done\ndata: {"assistant_message_id": 6, "content": "Ok"}'])
      )
    );
    await expect(streamMessage(3, "hi", "uz")).resolves.toMatchObject({ assistantMessageId: 6 });
  });
});
