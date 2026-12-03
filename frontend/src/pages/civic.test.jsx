import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import i18n from "../i18n";

const mockConfig = { guest_chat: false, loaded: true };
const mockAuth = { user: null };
const mockCategories = vi.fn();
vi.mock("../config/ConfigContext", () => ({ useConfig: () => mockConfig }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => mockAuth }));
vi.mock("../api/endpoints", () => ({
  scenariosApi: { categories: (...args) => mockCategories(...args) },
}));

import Landing from "./Landing";
import About from "./About";
import Guide from "./Guide";
import InstallCard from "../components/InstallCard";

const FREE_GUIDE = /Birinchi uch savol — ro'yxatsiz/;

function renderAt(node) {
  return render(<MemoryRouter>{node}</MemoryRouter>);
}

function Probe({ onState }) {
  onState(useLocation().state);
  return null;
}

beforeEach(async () => {
  await act(() => i18n.changeLanguage("uz"));
  mockConfig.guest_chat = false;
  mockAuth.user = null;
  mockCategories.mockReset();
  mockCategories.mockResolvedValue({
    data: [
      { slug: "identity-documents", name: "Shaxsiy hujjatlar", icon: "id", scenario_count: 3 },
      { slug: "business", name: "Biznes", icon: "work", scenario_count: 5 },
    ],
  });
  sessionStorage.clear();
});
afterEach(cleanup);

describe("Landing (single ask flow)", () => {
  it("renders one H1 and none of the removed marketing blocks", async () => {
    renderAt(<Landing />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Har bir savolga — aniq yo'l.");
    expect(screen.queryByText(/14 hudud/)).toBeNull();
    expect(screen.queryByRole("heading", { name: /Qoraqalpog'istondan/ })).toBeNull();
    expect(screen.queryByRole("heading", { name: /Hamma uchun/ })).toBeNull();
    expect(screen.queryByRole("heading", { name: /Uch qadamda/ })).toBeNull();
    expect(screen.queryByText(/Bepul boshlang|so'm/)).toBeNull();
    await screen.findAllByTestId("lp-group");
  });

  it("disables the ask button while the field is empty and enables it once typed", async () => {
    renderAt(<Landing />);
    const ask = screen.getByRole("button", { name: "So'rash" });
    expect(ask).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Savolingiz"), { target: { value: "Pasport?" } });
    expect(ask).toBeEnabled();
    await screen.findAllByTestId("lp-group");
  });

  it("shows the no-sign-up line with guest chat on and a sign-in link with it off", async () => {
    mockConfig.guest_chat = true;
    renderAt(<Landing />);
    expect(screen.getByText("Ro'yxatdan o'tmasdan")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Savol berish uchun kiring" })).toBeNull();
    await screen.findAllByTestId("lp-group");
    cleanup();
    mockConfig.guest_chat = false;
    renderAt(<Landing />);
    expect(screen.getByRole("link", { name: "Savol berish uchun kiring" })).toHaveAttribute("href", "/login");
    expect(screen.queryByText("Ro'yxatdan o'tmasdan")).toBeNull();
    await screen.findAllByTestId("lp-group");
  });

  it("never renders the mic as a link when speech recognition is unavailable", async () => {
    renderAt(<Landing />);
    expect(screen.queryByRole("link", { name: "Ovozli savol" })).toBeNull();
    await screen.findAllByTestId("lp-group");
  });

  it("renders four example chips that submit through askAiTarget", async () => {
    mockConfig.guest_chat = true;
    let state;
    render(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/chat" element={<Probe onState={(s) => (state = s)} />} />
        </Routes>
      </MemoryRouter>
    );
    const chips = screen.getAllByTestId("lp-example");
    expect(chips).toHaveLength(4);
    fireEvent.click(chips[3]);
    expect(state.prefill).toBe("Pensiya uchun qayerga murojaat qilaman?");
  });

  it("renders catalog groups linking to /scenarios#slug", async () => {
    renderAt(<Landing />);
    const groups = await screen.findAllByTestId("lp-group");
    expect(groups).toHaveLength(2);
    expect(groups[0]).toHaveAttribute("href", "/scenarios#identity-documents");
    expect(groups[1]).toHaveAttribute("href", "/scenarios#business");
  });

  it("renders no catalog block when the categories request fails", async () => {
    mockCategories.mockRejectedValue(new Error("down"));
    renderAt(<Landing />);
    await act(async () => {});
    expect(screen.queryAllByTestId("lp-group")).toHaveLength(0);
    expect(screen.queryByTestId("lp-groups")).toBeNull();
  });

  it("sends a guest's typed question to login with the question preserved", async () => {
    let state;
    render(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Probe onState={(s) => (state = s)} />} />
        </Routes>
      </MemoryRouter>
    );
    fireEvent.change(screen.getByLabelText("Savolingiz"), { target: { value: "Pasport?" } });
    fireEvent.click(screen.getByRole("button", { name: "So'rash" }));
    expect(state.prefill).toBe("Pasport?");
    expect(sessionStorage.getItem("govbot.pendingQuestion")).toBe("Pasport?");
  });
});

describe("About and Guide pages", () => {
  it("About renders its H1, the Hozir badge on Web and a CTA to /guide", () => {
    renderAt(<About />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Davlat bilan muloqot");
    expect(screen.getByText("Hozir")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Yo'riqnomani ochish" })).toHaveAttribute("href", "/guide");
  });

  it("About and Guide ask CTAs use the shared cta.ask label", () => {
    renderAt(<About />);
    expect(screen.getByRole("button", { name: "So'rash" })).toBeInTheDocument();
    cleanup();
    renderAt(<Guide />);
    expect(screen.getByRole("button", { name: "So'rash" })).toBeInTheDocument();
  });

  it("Guide renders its H1 and six steps; the free-questions sentence needs guest chat", () => {
    renderAt(<Guide />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("olti qadamda");
    expect(screen.getAllByRole("heading", { level: 2 }).length).toBeGreaterThanOrEqual(6);
    expect(screen.queryByText(FREE_GUIDE)).toBeNull();
    cleanup();
    mockConfig.guest_chat = true;
    renderAt(<Guide />);
    expect(document.body.textContent).toMatch(FREE_GUIDE);
  });
});

describe("InstallCard", () => {
  const originalUa = navigator.userAgent;
  afterEach(() => {
    Object.defineProperty(navigator, "userAgent", { value: originalUa, configurable: true });
  });

  it("shows the Share -> Add to Home Screen instruction on iOS", async () => {
    await act(() => i18n.changeLanguage("en"));
    Object.defineProperty(navigator, "userAgent", {
      value: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1",
      configurable: true,
    });
    render(<InstallCard />);
    expect(screen.getByRole("heading", { name: "Install app" })).toBeInTheDocument();
    expect(screen.getByText(/Share.*Add to Home Screen/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Install" })).toBeNull();
  });

  it("offers an Install button once beforeinstallprompt has been captured", async () => {
    await act(() => i18n.changeLanguage("en"));
    const prompt = vi.fn().mockResolvedValue(undefined);
    const event = new Event("beforeinstallprompt");
    Object.assign(event, { prompt, userChoice: Promise.resolve({ outcome: "accepted" }) });
    render(<InstallCard />);
    await act(async () => {
      window.dispatchEvent(event);
    });
    fireEvent.click(screen.getByRole("button", { name: /Install$/ }));
    expect(prompt).toHaveBeenCalledTimes(1);
  });

  it("renders nothing when the app is already installed (standalone)", async () => {
    await act(() => i18n.changeLanguage("en"));
    window.matchMedia = vi.fn().mockReturnValue({ matches: true });
    const { container } = render(<InstallCard />);
    expect(container).toBeEmptyDOMElement();
    delete window.matchMedia;
  });
});
