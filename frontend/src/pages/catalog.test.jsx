import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import i18n from "../i18n";

const mockCategories = vi.fn();
const mockList = vi.fn();

vi.mock("../config/ConfigContext", () => ({ useConfig: () => ({ guest_chat: false, loaded: true }) }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("../api/endpoints", () => ({
  scenariosApi: {
    categories: (...args) => mockCategories(...args),
    list: (...args) => mockList(...args),
  },
}));

import ScenarioCatalog from "./ScenarioCatalog";

const CATEGORIES = [
  { slug: "identity-documents", name: "Documents", icon: "", order: 1, scenario_count: 2 },
  { slug: "business", name: "Business", icon: "", order: 2, scenario_count: 1 },
];

const SCENARIOS = [
  { slug: "passport", title: "Passport", excerpt: "Get a passport", category: "identity-documents" },
  { slug: "id-card", title: "ID card", excerpt: "Get an ID card", category: "identity-documents" },
  { slug: "llc", title: "Register an LLC", excerpt: "Open a company", category: "business" },
];

let currentLocation;
function LocationProbe() {
  currentLocation = useLocation();
  return null;
}

function renderCatalog(entry = "/scenarios") {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/scenarios" element={<><ScenarioCatalog /><LocationProbe /></>} />
        <Route path="/login" element={<p>Login page</p>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(async () => {
  await act(() => i18n.changeLanguage("en"));
  mockCategories.mockResolvedValue({ data: CATEGORIES });
  mockList.mockImplementation((_lang, { search } = {}) =>
    Promise.resolve({ data: search ? [] : SCENARIOS })
  );
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  delete Element.prototype.scrollIntoView;
});

describe("scenario catalog", () => {
  it("uses the short catalog name as the heading", async () => {
    renderCatalog();
    expect(await screen.findByRole("heading", { level: 1, name: "Catalog" })).toBeTruthy();
  });

  it("groups topics into one section per category", async () => {
    const { container } = renderCatalog();
    const docs = await screen.findByRole("heading", { level: 2, name: "Documents" });
    const sections = container.querySelectorAll("section[id]");
    expect([...sections].map((s) => s.id)).toEqual(["identity-documents", "business"]);
    const docSection = docs.closest("section");
    expect(within(docSection).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual([
      "/scenarios/passport",
      "/scenarios/id-card",
    ]);
    expect(screen.getByRole("link", { name: /Business/ }).getAttribute("href")).toBe(
      "/scenarios#business"
    );
  });

  it("scrolls to the section named in the hash once data loads", async () => {
    renderCatalog("/scenarios#business");
    await screen.findByRole("heading", { level: 2, name: "Business" });
    await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalled());
    expect(currentLocation.hash).toBe("#business");
  });

  it("writes the search query to ?q= and shows a flat result list", async () => {
    mockList.mockImplementation((_lang, { search } = {}) =>
      Promise.resolve({ data: search ? [SCENARIOS[2]] : SCENARIOS })
    );
    const { container } = renderCatalog();
    await screen.findByRole("heading", { level: 2, name: "Documents" });
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "llc" } });
    await waitFor(() => expect(currentLocation.search).toBe("?q=llc"));
    await screen.findByRole("link", { name: /Register an LLC/ });
    expect(container.querySelectorAll("section[id]")).toHaveLength(0);
    expect(mockList).toHaveBeenLastCalledWith("en", expect.objectContaining({ search: "llc" }));
  });

  it("reads the query from the URL, including the legacy ?search= param", async () => {
    renderCatalog("/scenarios?search=visa");
    expect(await screen.findByRole("searchbox")).toHaveValue("visa");
    await waitFor(() =>
      expect(mockList).toHaveBeenCalledWith("en", expect.objectContaining({ search: "visa" }))
    );
  });

  it("offers to ask and to show everything when nothing matches", async () => {
    renderCatalog("/scenarios?q=zzz");
    const ask = await screen.findByRole("button", { name: "Ask" });
    const showAll = screen.getByRole("button", { name: "Show all" });
    fireEvent.click(showAll);
    await waitFor(() => expect(currentLocation.search).toBe(""));
    expect(await screen.findByRole("heading", { level: 2, name: "Documents" })).toBeTruthy();
    expect(ask).toBeTruthy();
  });

  it("sends the query to the ask flow", async () => {
    renderCatalog("/scenarios?q=zzz");
    fireEvent.click(await screen.findByRole("button", { name: "Ask" }));
    expect(await screen.findByText("Login page")).toBeTruthy();
  });
});
