import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import i18n from "../i18n";
import app from "../config/app.json";

const mockConfig = { guest_chat: true, loaded: true };
const mockAuth = { user: null };
vi.mock("../config/ConfigContext", () => ({ useConfig: () => mockConfig }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => mockAuth }));

import Footer from "./Footer";

function renderFooter() {
  return render(
    <MemoryRouter>
      <Footer />
    </MemoryRouter>
  );
}

beforeEach(async () => {
  await act(() => i18n.changeLanguage("uz"));
  mockConfig.guest_chat = true;
  mockAuth.user = null;
});
afterEach(cleanup);

describe("Footer", () => {
  it("has exactly four page links: catalog, ask, how it works, privacy", () => {
    renderFooter();
    const nav = screen.getByRole("navigation", { name: "Sahifalar" });
    const hrefs = within(nav).getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["/scenarios", "/chat", "/how", "/privacy"]);
    expect(within(nav).getByRole("link", { name: "So'rash" })).toBeInTheDocument();
  });

  it("sends the ask link to login when neither signed in nor guest chat", () => {
    mockConfig.guest_chat = false;
    renderFooter();
    expect(screen.getByRole("link", { name: "So'rash" })).toHaveAttribute("href", "/login");
  });

  it("has no terms link and exactly one legal line", () => {
    renderFooter();
    expect(screen.queryByRole("link", { name: /Foydalanish shartlari|Условия|Terms/ })).toBeNull();
    expect(
      screen.getByText("GovBot — davlat xizmati emas. Ma'lumot tanishish uchun; qarorni vakolatli organ qabul qiladi. © 2026")
    ).toBeInTheDocument();
    expect(screen.queryByText(/oddiy tilda tushuntiradi/)).toBeNull();
    expect(screen.queryByText(/© 2026 GovBot\./)).toBeNull();
  });

  it("keeps the three hotlines, the help links and the Android download", () => {
    renderFooter();
    for (const number of ["112", "1173", "1242"]) {
      expect(screen.getAllByRole("link", { name: new RegExp(number) })).toHaveLength(1);
    }
    expect(screen.getByRole("link", { name: /my\.gov\.uz — rasmiy/ })).toHaveAttribute("href", "https://my.gov.uz");
    const android = screen.getByRole("link", { name: "Android-ilova" });
    expect(android).toHaveAttribute("href", app.android.url);
    expect(android).toHaveAttribute("download");
  });

  it("points the foreigners link at the interface language", async () => {
    renderFooter();
    expect(screen.getByRole("link", { name: /chet elliklar/ })).toHaveAttribute(
      "href",
      "https://my.gov.uz/uz/for-foreigners"
    );
    await act(() => i18n.changeLanguage("en"));
    expect(screen.getByRole("link", { name: /for foreigners/ })).toHaveAttribute(
      "href",
      "https://my.gov.uz/en/for-foreigners"
    );
  });
});
