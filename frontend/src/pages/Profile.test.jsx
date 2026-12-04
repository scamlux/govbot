import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import i18n from "../i18n";
import { ThemeProvider } from "../theme/ThemeContext";

const mockAuth = {
  user: { email: "u@example.com", full_name: "Test", preferred_language: "ru" },
  logout: vi.fn(),
  updateProfile: vi.fn(),
  updatePreferredLanguage: vi.fn(),
};
vi.mock("../auth/AuthContext", () => ({ useAuth: () => mockAuth }));

const exportData = vi.fn();
vi.mock("../api/endpoints", () => ({
  authApi: { exportData: (...a) => exportData(...a), deleteAccount: vi.fn() },
}));

import Profile from "./Profile";

function renderProfile() {
  return render(
    <MemoryRouter>
      <ThemeProvider>
        <Profile />
      </ThemeProvider>
    </MemoryRouter>
  );
}

describe("Profile", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("ru");
    vi.clearAllMocks();
  });
  afterEach(cleanup);

  it("has no appearance section, accent swatches or chat backgrounds", () => {
    renderProfile();
    expect(document.querySelector(".swatch")).toBeNull();
    expect(screen.queryByText(/Оформление|Акцент|Фон чата/)).toBeNull();
    expect(document.documentElement.hasAttribute("data-accent")).toBe(false);
  });

  it("applies a language change immediately and persists it to the profile", () => {
    renderProfile();
    fireEvent.click(screen.getByRole("button", { name: "English" }));
    expect(i18n.language).toBe("en");
    expect(mockAuth.updatePreferredLanguage).toHaveBeenCalledWith("en");
  });

  it("has a sign-out button that logs out", () => {
    renderProfile();
    fireEvent.click(screen.getByRole("button", { name: "Выйти" }));
    expect(mockAuth.logout).toHaveBeenCalled();
  });

  it("shows a message when export fails", async () => {
    exportData.mockRejectedValueOnce(new Error("boom"));
    renderProfile();
    fireEvent.click(screen.getByRole("button", { name: /Скачать мои данные|данные/i }));
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
  });
});
