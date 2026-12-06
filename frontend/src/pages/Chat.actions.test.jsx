import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import i18n from "../i18n";

const mocks = vi.hoisted(() => ({
  user: { email: "a@b.c" },
  config: { ai_mode: "live" },
  conversations: [],
  streamMessage: vi.fn(),
  streamGuestMessage: vi.fn(),
}));

vi.mock("../api/endpoints", () => ({
  chatApi: {
    conversations: () => Promise.resolve({ data: mocks.conversations }),
    conversation: () => Promise.resolve({ data: { messages: [] } }),
    createConversation: () => Promise.resolve({ data: { id: 99, title: "" } }),
    deleteConversation: () => Promise.resolve({}),
    feedback: () => Promise.resolve({}),
  },
  streamMessage: (...args) => mocks.streamMessage(...args),
  streamGuestMessage: (...args) => mocks.streamGuestMessage(...args),
  fetchRelated: () => Promise.resolve([]),
}));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("../config/ConfigContext", () => ({ useConfig: () => mocks.config }));

import Chat from "./Chat";
import { groupConversations } from "../chat/groupConversations";

const DAY_MS = 86_400_000;

function renderChat(props = {}) {
  return render(
    <MemoryRouter>
      <Chat {...props} />
    </MemoryRouter>
  );
}

function ask(text) {
  fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
  fireEvent.submit(screen.getByRole("textbox").closest("form"));
}

function statusError(status, detail) {
  return Object.assign(new Error(`status ${status}`), { status, detail });
}

beforeEach(async () => {
  await i18n.changeLanguage("uz");
  mocks.user = { email: "a@b.c" };
  mocks.config = { ai_mode: "live" };
  mocks.conversations = [];
  mocks.streamMessage.mockReset();
  mocks.streamGuestMessage.mockReset();
});

afterEach(() => cleanup());

describe("Chat actions", () => {
  it("opens without any onboarding dialog and keeps the one-line disclaimer", () => {
    renderChat();

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent("sun'iy intellekt yordamchisi");
  });

  it("does not offer a plain-language checkbox or language badge in the composer", () => {
    renderChat();

    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(document.querySelector(".lang-indicator")).toBeNull();
  });

  it("swaps the send icon for a different stop icon while a reply streams", async () => {
    mocks.streamMessage.mockReturnValue(new Promise(() => {}));
    renderChat();

    const sendButton = screen.getByRole("button", { name: "Yuborish" });
    const sendIcon = sendButton.querySelector("svg").innerHTML;
    expect(sendIcon).not.toBe("");

    ask("Pasport");
    const stopButton = await screen.findByRole("button", { name: "Javobni to'xtatish" });
    const stopIcon = stopButton.querySelector("svg").innerHTML;

    expect(stopIcon).not.toBe("");
    expect(stopIcon).not.toBe(sendIcon);
    expect(document.body.textContent).not.toMatch(/[↑■\u{1F3A4}]/u);
  });

  it("re-reads the plain-language setting on each send", async () => {
    mocks.streamMessage.mockRejectedValue(statusError(500));
    renderChat();

    localStorage.setItem("govbot.plainLanguage", "1");
    ask("Birinchi");
    await waitFor(() => expect(mocks.streamMessage).toHaveBeenCalledTimes(1));
    expect(mocks.streamMessage.mock.calls[0][3].plain).toBe(true);
    localStorage.setItem("govbot.plainLanguage", "0");
  });

  it("shows the server's plan-limit text on 402", async () => {
    mocks.streamMessage.mockRejectedValue(statusError(402, "Kunlik limit tugadi (5/5)."));
    renderChat();

    ask("Savol");

    expect(await screen.findByText("Kunlik limit tugadi (5/5).")).toBeInTheDocument();
  });

  it("falls back to the plan-limit copy on 402 without a detail", async () => {
    mocks.streamMessage.mockRejectedValue(statusError(402));
    renderChat();

    ask("Savol");

    expect(await screen.findByText(/Tarif limitiga yetdingiz/)).toBeInTheDocument();
  });

  it("shows the guest limit with a sign-in button on guest 429", async () => {
    mocks.user = null;
    mocks.config = { ai_mode: "live", guest_chat: true };
    mocks.streamGuestMessage.mockRejectedValue(statusError(429));
    renderChat({ guest: true });

    ask("Savol");

    expect(await screen.findByText(/Bugungi limit tugadi/)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Kirish" }).length).toBeGreaterThan(0);
  });

  it("keeps the generic rate-limit text for a signed-in 429", async () => {
    mocks.streamMessage.mockRejectedValue(statusError(429));
    renderChat();

    ask("Savol");

    expect(await screen.findByText(/Qisqa vaqtda juda ko'p savol/)).toBeInTheDocument();
  });

  it("groups conversations under Today / This week / Earlier", async () => {
    const now = Date.now();
    mocks.conversations = [
      { id: 1, title: "Bugungi", updated_at: new Date(now).toISOString() },
      { id: 2, title: "Hafta", updated_at: new Date(now - 3 * DAY_MS).toISOString() },
      { id: 3, title: "Eski", updated_at: new Date(now - 30 * DAY_MS).toISOString() },
    ];
    renderChat();

    expect(await screen.findByText("Bugun")).toBeInTheDocument();
    expect(screen.getByText("Shu hafta")).toBeInTheDocument();
    expect(screen.getByText("Avvalroq")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Eski" })).toBeInTheDocument();
  });
});

describe("groupConversations", () => {
  it("omits empty groups and keeps incoming order within a group", () => {
    const now = new Date("2026-12-03T12:00:00");
    const groups = groupConversations(
      [
        { id: 1, updated_at: "2026-12-03T09:00:00" },
        { id: 2, updated_at: "2026-12-03T08:00:00" },
        { id: 3, updated_at: "2026-10-01T08:00:00" },
      ],
      now
    );

    expect(groups.map((g) => g.labelKey)).toEqual(["r6.groupToday", "r6.groupEarlier"]);
    expect(groups[0].items.map((c) => c.id)).toEqual([1, 2]);
  });
});

describe("QA sweep — streaming state", () => {
  /** A reply that streams one delta, then hangs until the request is aborted. */
  function hangingStream() {
    return (_id, _content, _lang, cb) =>
      new Promise((_, reject) => {
        cb.onDelta?.("Pasport ");
        cb.signal?.addEventListener("abort", () =>
          reject(Object.assign(new Error("aborted"), { name: "AbortError" }))
        );
      });
  }

  it("QA-11: 'New chat' during a reply clears the typing bubble", async () => {
    mocks.streamMessage.mockImplementation(hangingStream());
    renderChat();
    ask("Pasport");
    await waitFor(() => expect(document.querySelector(".cursor-blink")).toBeInTheDocument());

    fireEvent.click(screen.getAllByRole("button", { name: "Yangi suhbat" })[0]);

    await waitFor(() => expect(document.querySelector(".cursor-blink")).toBeNull());
  });

  it("QA-11: opening another conversation mid-reply clears the bubble, later deltas stay out", async () => {
    mocks.conversations = [{ id: 7, title: "Eski suhbat", updated_at: new Date().toISOString() }];
    let callbacks;
    mocks.streamMessage.mockImplementation((_id, _c, _l, cb) => {
      callbacks = cb;
      cb.onDelta?.("Pasport ");
      return new Promise(() => {}); // keeps streaming in the background
    });
    renderChat();
    ask("Pasport");
    await waitFor(() => expect(document.querySelector(".cursor-blink")).toBeInTheDocument());

    fireEvent.click(await screen.findByRole("button", { name: "Eski suhbat" }));
    await waitFor(() => expect(document.querySelector(".cursor-blink")).toBeNull());

    act(() => callbacks.onDelta("ZQXLATE")); // the old stream is still talking
    expect(document.querySelector(".cursor-blink")).toBeNull();
    expect(screen.queryByText(/ZQXLATE/)).not.toBeInTheDocument();
    mocks.conversations = [];
  });

  it("QA-12: a dropped stream keeps the partial text and shows the error", async () => {
    mocks.streamMessage.mockImplementation((_id, _c, _l, cb) => {
      cb.onDelta?.("Pasport uchun ");
      return Promise.reject(
        Object.assign(new Error("cut"), { code: "stream_interrupted", partial: "Pasport uchun" })
      );
    });
    renderChat();
    ask("Pasport");

    // Wait for the final state: the kept partial (marked as stopped) plus the error notice.
    await waitFor(() => expect(screen.getByText(/Javob to'xtatildi/)).toBeInTheDocument());
    expect(screen.getByText(/Pasport uchun/)).toBeInTheDocument();
    expect(document.querySelector(".msg-notice, [class*='notice']")).not.toBeNull();
    expect(document.querySelector(".cursor-blink")).toBeNull();
  });
});
