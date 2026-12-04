import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import i18n from "../i18n";
import { ThemeProvider } from "../theme/ThemeContext";

const auth = { user: null, isAdmin: false, logout: vi.fn(), updatePreferredLanguage: vi.fn() };
vi.mock("../auth/AuthContext", () => ({ useAuth: () => auth }));

import Navbar from "./Navbar";

function renderBar() {
  return render(
    <MemoryRouter>
      <ThemeProvider>
        <Navbar onOpenSearch={() => {}} />
      </ThemeProvider>
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage("uz");
  auth.user = null;
  auth.logout.mockClear();
});
afterEach(() => cleanup());

describe("Navbar", () => {
  it("has no hotline link and no eye toggle", () => {
    const { container } = renderBar();
    expect(container.querySelector('a[href="tel:1242"]')).toBeNull();
    expect(container.querySelector(".tool-a11y")).toBeNull();
  });

  it("offers the reading menu next to search", () => {
    renderBar();
    expect(screen.getByRole("button", { name: "O'qish sozlamalari" })).toBeInTheDocument();
  });

  it("shows login for guests and no avatar menu", () => {
    renderBar();
    expect(screen.getAllByRole("link", { name: i18n.t("nav.login") }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: i18n.t("nav.profile") })).toBeNull();
  });

  it("puts profile and logout inside the avatar menu", () => {
    auth.user = { display_name: "Umar", avatar_url: "" };
    renderBar();
    const trigger = screen.getByRole("button", { name: i18n.t("nav.profile") });
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    fireEvent.click(trigger);
    expect(screen.getByRole("menuitem", { name: i18n.t("nav.profile") })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: i18n.t("nav.logout") }));
    expect(auth.logout).toHaveBeenCalled();
  });
});
