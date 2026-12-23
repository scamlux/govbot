// Regression tests for the 2026-12-06 QA sweep (docs/archive/2026/research/qa-2026-12-06.md), web side.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import ReactMarkdown from "react-markdown";

import i18n from "./i18n";

const mocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("./api/endpoints", () => ({ scenariosApi: { list: (...a) => mocks.list(...a) } }));
vi.mock("./auth/AuthContext", () => ({ useAuth: () => ({ user: { email: "a@b.c" } }) }));
vi.mock("./config/ConfigContext", () => ({ useConfig: () => ({ guest_chat: false }) }));

import { markdownComponents } from "./components/markdownLinks";
import SourceChips from "./components/SourceChips";
import Composer from "./chat/Composer";
import ConversationList from "./chat/ConversationList";
import CommandPalette from "./components/CommandPalette";
import { shouldReloadForStaleChunk } from "./utils/staleChunk";

beforeEach(async () => {
  await i18n.changeLanguage("uz");
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("QA-13 markdown links", () => {
  it("opens external links in a new tab and keeps in-app links in place", () => {
    render(
      <MemoryRouter>
        <ReactMarkdown components={markdownComponents}>
          {"[Portal](https://my.gov.uz) and [topic](/scenarios/passport-renewal)"}
        </ReactMarkdown>
      </MemoryRouter>
    );
    const external = screen.getByRole("link", { name: "Portal" });
    expect(external).toHaveAttribute("target", "_blank");
    expect(external).toHaveAttribute("rel", "noopener noreferrer");
    const internal = screen.getByRole("link", { name: "topic" });
    expect(internal).not.toHaveAttribute("target");
  });
});

describe("QA-19 source chip links", () => {
  it("never turns a non-http(s) source url into a link", () => {
    render(
      <MemoryRouter>
        <SourceChips
          sources={[
            { type: "web", title: "Evil", url: "javascript:alert(1)" },
            { type: "web", title: "Gov", url: "https://gov.uz/page" },
          ]}
        />
      </MemoryRouter>
    );
    expect(screen.queryByRole("link", { name: "Evil" })).not.toBeInTheDocument();
    expect(screen.getByText("Evil")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Gov" })).toHaveAttribute("href", "https://gov.uz/page");
  });
});

describe("QA-16 composer and IME", () => {
  function renderComposer(onSubmit) {
    render(
      <Composer
        input="salom"
        inputRef={{ current: null }}
        maxChars={4000}
        sending={false}
        voice={{ supported: false }}
        onChange={() => {}}
        onSubmit={onSubmit}
        onStop={() => {}}
      />
    );
    return screen.getByRole("textbox");
  }

  it("does not send when Enter only confirms an IME composition", () => {
    const onSubmit = vi.fn();
    const box = renderComposer(onSubmit);
    fireEvent.keyDown(box, { key: "Enter", isComposing: true });
    fireEvent.keyDown(box, { key: "Enter", keyCode: 229 });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("still sends on a plain Enter", () => {
    const onSubmit = vi.fn();
    const box = renderComposer(onSubmit);
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe("QA-14 conversations drawer", () => {
  function stubDrawer(matches) {
    vi.stubGlobal("matchMedia", () => ({
      matches,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  }
  const list = (open) => (
    <ConversationList conversations={[]} activeId={null} open={open} onNew={() => {}} onOpen={() => {}} onDelete={() => {}} />
  );

  it("is inert while closed on a narrow screen", () => {
    stubDrawer(true);
    const { container } = render(list(false));
    expect(container.querySelector("aside")).toHaveAttribute("inert");
  });

  it("is reachable once opened, and always on a wide screen", () => {
    stubDrawer(true);
    const { container, rerender } = render(list(true));
    expect(container.querySelector("aside")).not.toHaveAttribute("inert");
    stubDrawer(false);
    rerender(list(false));
    cleanup();
    const wide = render(list(false));
    expect(wide.container.querySelector("aside")).not.toHaveAttribute("inert");
  });
});

describe("QA-15 stale chunk reload", () => {
  it("reloads once, then not again within a minute", () => {
    const store = new Map();
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    expect(shouldReloadForStaleChunk(1_000_000, storage)).toBe(true);
    expect(shouldReloadForStaleChunk(1_030_000, storage)).toBe(false);
    expect(shouldReloadForStaleChunk(1_100_001, storage)).toBe(true);
  });

  it("never loops when storage is blocked", () => {
    const storage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {},
    };
    expect(shouldReloadForStaleChunk(1, storage)).toBe(false);
  });
});

describe("QA-17 search palette", () => {
  function Where() {
    return <span data-testid="where">{useLocation().pathname}</span>;
  }

  it("Enter during the debounce never opens the previous query's top hit", async () => {
    vi.useFakeTimers();
    mocks.list.mockResolvedValue({ data: [{ slug: "passport-renewal", title: "Pasport", excerpt: "" }] });
    render(
      <MemoryRouter initialEntries={["/"]}>
        <CommandPalette open onClose={() => {}} />
        <Routes>
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    );
    const box = screen.getByRole("combobox");
    fireEvent.change(box, { target: { value: "pasport" } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(350);
    });
    expect(screen.getByText("Pasport")).toBeInTheDocument();

    fireEvent.change(box, { target: { value: "viza" } }); // new query, debounce not elapsed
    expect(screen.queryByText("Pasport")).not.toBeInTheDocument();
    fireEvent.keyDown(box, { key: "Enter" });
    expect(screen.getByTestId("where")).not.toHaveTextContent("/scenarios/passport-renewal");
  });
});
