import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import i18n from "../i18n";

const mockDetail = vi.fn();

vi.mock("../config/ConfigContext", () => ({ useConfig: () => ({ guest_chat: false, loaded: true }) }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("../api/endpoints", () => ({
  scenariosApi: { detail: (...args) => mockDetail(...args) },
}));

import ScenarioDetail from "./ScenarioDetail";

const SOURCE = "https://my.gov.uz/en/service/1";
const BASE = {
  slug: "passport",
  title: "Passport",
  body: "1. Apply online.\n2. Pay the fee.",
  source_url: SOURCE,
  updated_at: "2026-10-01T10:00:00Z",
  verified_at: null,
  checklist: [],
  category: { slug: "identity-documents", name: "Documents", icon: "" },
};

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={["/scenarios/passport"]}>
      <Routes>
        <Route path="/scenarios/:slug" element={<ScenarioDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(async () => {
  await act(() => i18n.changeLanguage("en"));
  mockDetail.mockResolvedValue({ data: BASE });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("scenario detail", () => {
  it("shows Catalog › Category breadcrumbs without a home crumb", async () => {
    renderDetail();
    const nav = await screen.findByRole("navigation", { name: "breadcrumb" });
    const links = [...nav.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href")]);
    expect(links).toEqual([
      ["Catalog", "/scenarios"],
      ["Documents", "/scenarios#identity-documents"],
    ]);
  });

  it("has no checklist section when the list is empty", async () => {
    renderDetail();
    await screen.findByRole("heading", { level: 1, name: "Passport" });
    expect(screen.queryByRole("heading", { name: "Documents to prepare" })).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("shows the checklist after the body when items exist", async () => {
    mockDetail.mockResolvedValue({ data: { ...BASE, checklist: ["Old passport"] } });
    const { container } = renderDetail();
    const heading = await screen.findByRole("heading", { name: "Documents to prepare" });
    const body = container.querySelector(".detail-body");
    expect(body.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Old passport" })).toBeTruthy();
  });

  it("links to the official source exactly once", async () => {
    const { container } = renderDetail();
    await screen.findByRole("heading", { level: 1, name: "Passport" });
    expect(container.querySelectorAll(`a[href="${SOURCE}"]`)).toHaveLength(1);
  });

  it("shows the verified date in the meta line when verified", async () => {
    mockDetail.mockResolvedValue({ data: { ...BASE, verified_at: "2026-10-28" } });
    renderDetail();
    expect(await screen.findByText(/^verified /)).toBeTruthy();
    expect(screen.queryByText(/under review/)).toBeNull();
  });

  it("ends with a non-sticky ask button and a menu with Copy link", async () => {
    const writeText = vi.fn().mockResolvedValue();
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const { container } = renderDetail();
    expect(await screen.findByRole("button", { name: "Ask" })).toBeTruthy();
    expect(container.querySelector(".sticky-ask")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy link" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/scenarios/passport`));
    expect(await screen.findByText("Link copied")).toBeTruthy();
  });

  it("shows a short not-found message with a way back", async () => {
    mockDetail.mockRejectedValue(new Error("404"));
    renderDetail();
    expect(await screen.findByRole("heading", { name: "No such topic" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to catalog" }).getAttribute("href")).toBe("/scenarios");
  });
});
