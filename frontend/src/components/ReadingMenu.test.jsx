import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import i18n from "../i18n";
import { ThemeProvider } from "../theme/ThemeContext";
import ReadingMenu from "./ReadingMenu";

function renderMenu() {
  return render(
    <ThemeProvider>
      <ReadingMenu />
    </ThemeProvider>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage("uz");
  localStorage.clear();
  document.documentElement.removeAttribute("data-a11y");
});
afterEach(() => cleanup());

describe("ReadingMenu", () => {
  it("shows a closed Aa trigger labelled in the active language", () => {
    renderMenu();
    const trigger = screen.getByRole("button", { name: "O'qish sozlamalari" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens a panel and closes on Escape returning focus", () => {
    renderMenu();
    const trigger = screen.getByRole("button", { name: "O'qish sozlamalari" });
    fireEvent.click(trigger);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("sets the font size on <html>", () => {
    renderMenu();
    fireEvent.click(screen.getByRole("button", { name: "O'qish sozlamalari" }));
    const xl = screen.getByRole("button", { name: i18n.t("profile.font_xl") });
    fireEvent.click(xl);
    expect(document.documentElement.getAttribute("data-font")).toBe("xl");
    expect(xl).toHaveAttribute("aria-pressed", "true");
  });

  it("toggles high contrast and persists it", () => {
    renderMenu();
    fireEvent.click(screen.getByRole("button", { name: "O'qish sozlamalari" }));
    const sw = screen.getByRole("switch", { name: "Yuqori kontrast" });
    fireEvent.click(sw);
    expect(document.documentElement.getAttribute("data-a11y")).toBe("high");
    expect(localStorage.getItem("govbot.a11y")).toBe("high");
    fireEvent.click(sw);
    expect(document.documentElement.hasAttribute("data-a11y")).toBe(false);
  });

  it("toggles plain language in the format Chat reads", () => {
    renderMenu();
    fireEvent.click(screen.getByRole("button", { name: "O'qish sozlamalari" }));
    const sw = screen.getByRole("switch", { name: "Oddiy til" });
    fireEvent.click(sw);
    expect(localStorage.getItem("govbot.plainLanguage")).toBe("1");
    expect(sw).toHaveAttribute("aria-checked", "true");
    fireEvent.click(sw);
    expect(localStorage.getItem("govbot.plainLanguage")).toBe("0");
  });

  it("localizes the label", async () => {
    await i18n.changeLanguage("ru");
    renderMenu();
    expect(screen.getByRole("button", { name: "Настройки чтения" })).toBeInTheDocument();
  });
});
