import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import i18n from "../i18n";
import { ThemeProvider } from "../theme/ThemeContext";

const mockConfig = { guest_chat: true, loaded: true };
const mockAuth = { user: null, isAdmin: false, loading: false, logout: vi.fn(), updatePreferredLanguage: vi.fn() };
vi.mock("../config/ConfigContext", () => ({ useConfig: () => mockConfig }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => mockAuth }));

import App from "../App";
import How from "./How";
import Privacy from "./Privacy";

function renderAt(node) {
  return render(<MemoryRouter>{node}</MemoryRouter>);
}

function renderApp(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </MemoryRouter>
  );
}

beforeEach(async () => {
  await act(() => i18n.changeLanguage("uz"));
  mockConfig.guest_chat = true;
  mockAuth.user = null;
});
afterEach(cleanup);

describe("How page", () => {
  it("renders the H1, three steps, four answer stages, four principles, the app card and one ask button", () => {
    renderAt(<How />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Bu qanday ishlaydi");
    expect(screen.getAllByTestId("how-step")).toHaveLength(3);
    expect(screen.getAllByTestId("how-stage")).toHaveLength(4);
    expect(screen.getAllByTestId("how-principle")).toHaveLength(4);
    expect(screen.getAllByTestId("how-roadmap")).toHaveLength(4);
    expect(screen.getByRole("heading", { name: "GovBot Android uchun" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "So'rash" })).toHaveLength(1);
  });

  it("drops the removed guide steps, the protection stage and the second demo dialogue", () => {
    renderAt(<How />);
    expect(screen.queryByText(/Eslatma qo'ying|O'zingizga moslang|Saqlash uchun kiring/)).toBeNull();
    expect(screen.queryByText("Himoya")).toBeNull();
    expect(screen.queryByText(/YaTT ochish uchun nima kerak/)).toBeNull();
    expect(screen.queryByRole("link", { name: /Yo'riqnomani ochish/ })).toBeNull();
  });

  it("states the source link appears when found and that the Android app is ready", () => {
    renderAt(<How />);
    expect(screen.getByText("Rasmiy manbaga havola — topilganda")).toBeInTheDocument();
    expect(screen.getByText(/Android-ilova — tayyor/)).toBeInTheDocument();
    expect(screen.queryByText(/har javobda havola/)).toBeNull();
  });
});

describe("legacy routes", () => {
  it.each(["/about", "/guide"])("%s redirects to the How page", async (path) => {
    renderApp(path);
    expect(await screen.findByRole("heading", { level: 1, name: /Bu qanday ishlaydi/ })).toBeInTheDocument();
    expect(document.title).toBe("Bu qanday ishlaydi — GovBot");
  });
});

describe("Privacy page", () => {
  it("is written in the interface language, keeps the draft line and shows the help block once", () => {
    renderAt(<Privacy />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Maxfiylik");
    expect(screen.getByText("Loyiha — yuridik tekshiruvni kutmoqda")).toBeInTheDocument();
    expect(document.body.textContent).toMatch(/OpenAI/);
    expect(document.body.textContent).not.toMatch(/What we store|Draft — pending/);
    expect(screen.getAllByRole("link", { name: /112/ })).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Profil" })).toHaveAttribute("href", "/profile");
  });

  it("switches to Russian with the interface", async () => {
    await act(() => i18n.changeLanguage("ru"));
    renderAt(<Privacy />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Конфиденциальность");
    expect(screen.getByText("Проект — ожидает юридической проверки")).toBeInTheDocument();
  });
});
