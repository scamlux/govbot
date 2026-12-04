import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import i18n from "../i18n";
import MessageBubble from "./MessageBubble";

// MessageBubble may render a react-router <Link> for scenario source chips, so
// every render is wrapped in a router. Assertions target the "uz" locale (the
// app default), so pin the shared i18n singleton before each test.
function renderBubble(ui) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

beforeEach(async () => {
  await i18n.changeLanguage("uz");
});

afterEach(() => {
  cleanup();
});

describe("MessageBubble", () => {
  it("renders a user message as plain text under the 'you' author label", () => {
    renderBubble(<MessageBubble role="user" content="Salom bot" />);

    expect(screen.getByText("Siz")).toBeInTheDocument();
    expect(screen.getByText("Salom bot")).toBeInTheDocument();
  });

  it("renders an assistant message with the GovBot label and a typing cursor while pending", () => {
    const { container } = renderBubble(
      <MessageBubble role="assistant" content="Javob matni" pending />
    );

    expect(screen.getByText("GovBot")).toBeInTheDocument();
    expect(screen.getByText("Javob matni")).toBeInTheDocument();
    // The blinking cursor only appears while the stream is still open.
    expect(container.querySelector(".cursor-blink")).toBeInTheDocument();
  });

  it("renders a web source chip with an external link and the live-search badge", () => {
    renderBubble(
      <MessageBubble
        role="assistant"
        content="Answer"
        sources={[{ type: "web", title: "Gov portal", source_url: "https://e.gov.uz" }]}
      />
    );

    expect(screen.getByText("Manbalar:")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Gov portal" });
    expect(link).toHaveAttribute("href", "https://e.gov.uz");
    // "web" sources get the live-search badge; scenario/kb sources do not.
    expect(screen.getByText("jonli qidiruv")).toBeInTheDocument();
  });

  it("calls onFeedback with (messageId, 'up', '') when the thumbs-up is clicked", () => {
    const onFeedback = vi.fn();
    renderBubble(
      <MessageBubble role="assistant" content="Answer" messageId={42} onFeedback={onFeedback} />
    );

    fireEvent.click(screen.getByRole("button", { name: "Foydali" }));

    expect(onFeedback).toHaveBeenCalledWith(42, "up", "");
  });

  it("shows two visible text feedback actions and one overflow menu under a real answer", () => {
    renderBubble(
      <MessageBubble role="assistant" content="Answer" messageId={5} onFeedback={() => {}} />
    );

    expect(screen.getByRole("button", { name: "Foydali" })).toHaveTextContent("Foydali");
    expect(screen.getByRole("button", { name: "Foydali emas" })).toHaveTextContent("Foydali emas");
    expect(screen.getByRole("button", { name: "Boshqa amallar" })).toHaveAttribute(
      "aria-haspopup",
      "menu"
    );
    // Copy lives in the menu, not on the bubble.
    expect(screen.queryByRole("menuitem", { name: "Nusxalash" })).not.toBeInTheDocument();
  });

  it("offers Copy in the menu, writes to the clipboard and confirms briefly", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderBubble(<MessageBubble role="assistant" content="Matn" messageId={5} onFeedback={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: "Boshqa amallar" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Nusxalash" }));

    expect(writeText).toHaveBeenCalledWith("Matn");
    expect(await screen.findByText("Nusxalandi")).toBeInTheDocument();
  });

  it("toggles inline help contacts from the Help menu item", () => {
    renderBubble(<MessageBubble role="assistant" content="Matn" messageId={5} onFeedback={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: "Boshqa amallar" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Yordam: 112/ }));

    expect(document.querySelector('a[href="tel:1173"]')).toBeTruthy();
  });

  it("lists Read aloud only when the browser has a voice", () => {
    renderBubble(<MessageBubble role="assistant" content="Matn" messageId={5} onFeedback={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Boshqa amallar" }));
    expect(screen.queryByRole("menuitem", { name: "Ovoz chiqarib o'qish" })).not.toBeInTheDocument();
    cleanup();

    window.speechSynthesis = {
      getVoices: () => [{ lang: "uz-UZ" }],
      addEventListener() {},
      removeEventListener() {},
      cancel() {},
      speak() {},
    };
    try {
      renderBubble(<MessageBubble role="assistant" content="Matn" messageId={5} onFeedback={() => {}} />);
      fireEvent.click(screen.getByRole("button", { name: "Boshqa amallar" }));
      expect(screen.getAllByRole("menuitem").some((el) => /o'qish/i.test(el.textContent))).toBe(true);
    } finally {
      delete window.speechSynthesis;
    }
  });

  it("renders exactly one link per source chip, with an icon and no emoji glyphs", () => {
    const { container } = renderBubble(
      <MessageBubble
        role="assistant"
        content="Answer"
        messageId={5}
        onFeedback={() => {}}
        sources={[
          { type: "scenario", slug: "visa", title: "Visa", source_url: "https://my.gov.uz/visa" },
          { type: "web", title: "Portal", source_url: "https://e.gov.uz" },
        ]}
      />
    );

    const chips = container.querySelectorAll(".source-chip");
    expect(chips).toHaveLength(2);
    chips.forEach((chip) => {
      expect(chip.querySelectorAll("a")).toHaveLength(1);
      expect(chip.querySelector("svg")).not.toBeNull();
    });
    expect(container.textContent).not.toMatch(/[\u{1F300}-\u{1FAFF}\u2191\u25A0\u2197]/u);
  });

  it("merges the ungrounded and answered-in notes into one quiet line", () => {
    const { container } = renderBubble(
      <MessageBubble
        role="assistant"
        content="Answer"
        messageId={5}
        sources={[]}
        language="en"
        uiLanguage="uz"
        langNames={{ en: "English" }}
      />
    );

    const notes = container.querySelectorAll(".answer-note");
    expect(notes).toHaveLength(1);
    expect(notes[0].textContent).toMatch(/English/);
    expect(notes[0].textContent).toMatch(/\S\s·\s\S/);
  });

  it("shows no actions on error notices", () => {
    renderBubble(<MessageBubble role="assistant" content="x" kind="error" messageId={5} onFeedback={() => {}} />);
    expect(screen.queryByRole("button", { name: "Boshqa amallar" })).not.toBeInTheDocument();
  });
});
