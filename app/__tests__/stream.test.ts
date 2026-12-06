import { ApiError } from "../src/api/errors";
import { STREAM_ACCEPT, streamMessage } from "../src/api/stream";
import { tokenStore } from "../src/api/tokens";

const mockSecure = new Map<string, string>();
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async (key: string) => mockSecure.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => void mockSecure.set(key, value)),
  deleteItemAsync: jest.fn(async (key: string) => void mockSecure.delete(key)),
}));

const mockStreamingFetch = jest.fn();
jest.mock("expo/fetch", () => ({ fetch: (...args: unknown[]) => mockStreamingFetch(...args) }));

/** A Response-like object whose body streams the given SSE frames. */
function sse(status: number, frames: string[]) {
  const encoder = new TextEncoder();
  const chunks = frames.map((frame) => encoder.encode(frame));
  let index = 0;
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => "",
    body: {
      getReader: () => ({
        read: async () => (index < chunks.length ? { value: chunks[index++], done: false } : { value: undefined, done: true }),
        releaseLock: () => undefined,
      }),
    },
  };
}

beforeEach(() => {
  mockStreamingFetch.mockReset();
  tokenStore.setAccess("access-1");
});

describe("streamMessage", () => {
  it("asks for text/event-stream with a */* fallback so DRF content negotiation passes (406 regression)", async () => {
    mockStreamingFetch.mockResolvedValue(sse(200, ['event: delta\ndata: {"delta":"Hi"}\n\n', "event: done\ndata: {}\n\n"]));
    const deltas: string[] = [];
    await streamMessage(7, "hello", "ru", { onDelta: (text) => deltas.push(text) });

    const [url, init] = mockStreamingFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/conversations/7/messages/stream/");
    const headers = init.headers as Record<string, string>;
    expect(headers.Accept).toBe(STREAM_ACCEPT);
    expect(STREAM_ACCEPT).toMatch(/\*\/\*/);
    expect(headers.Authorization).toBe("Bearer access-1");
    expect(deltas).toEqual(["Hi"]);
  });

  it("treats a body that closes before `done` as an interrupted stream, not an answer (QA-12)", async () => {
    mockStreamingFetch.mockResolvedValue(sse(200, ['event: delta\ndata: {"delta":"Pasport "}\n\n']));
    const deltas: string[] = [];
    const call = streamMessage(7, "hello", "ru", { onDelta: (text) => deltas.push(text) });
    await expect(call).rejects.toMatchObject({ status: 0, code: "interrupted" });
    await expect(call).rejects.toBeInstanceOf(ApiError);
    expect(deltas).toEqual(["Pasport "]); // the partial still reached the UI before the error
  });

  it("surfaces a non-2xx stream open as an ApiError with the status", async () => {
    mockStreamingFetch.mockResolvedValue({ ok: false, status: 406, text: async () => JSON.stringify({ detail: "Could not satisfy the request Accept header." }), body: null });
    await expect(streamMessage(7, "hello", "ru")).rejects.toMatchObject({ status: 406 });
    await expect(streamMessage(7, "hello", "ru")).rejects.toBeInstanceOf(ApiError);
  });
});
