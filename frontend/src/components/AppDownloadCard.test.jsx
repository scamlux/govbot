import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";

import i18n from "../i18n";
import app from "../config/app.json";
import AppDownloadCard from "./AppDownloadCard";

const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1";
const originalUa = navigator.userAgent;

beforeEach(async () => {
  await act(() => i18n.changeLanguage("en"));
});

afterEach(() => {
  cleanup();
  Object.defineProperty(navigator, "userAgent", { value: originalUa, configurable: true });
  delete window.matchMedia;
});

describe("AppDownloadCard", () => {
  it("renders the title, one-line text and the APK download link from app.json", () => {
    render(<AppDownloadCard />);

    expect(screen.getByRole("heading", { name: "GovBot for Android" })).toBeInTheDocument();
    expect(screen.getByText(/Questions, catalog and reminders on your phone/)).toBeInTheDocument();

    const link = screen.getByRole("link", { name: /Download APK · 2\.0 · 50 MB/ });
    expect(link).toHaveAttribute("href", app.android.url);
    expect(link).toHaveAttribute("download");
    expect(link).toHaveAttribute("rel", "noopener");
    expect(link.className).toMatch(/ds-btn--primary/);
  });

  it("shows requirements, the verify/install steps and the SHA-256", () => {
    const { container } = render(<AppDownloadCard />);

    expect(screen.getByText(/Android 7\+ · allow installs from unknown sources/)).toBeInTheDocument();
    expect(container.querySelector("details summary")).toHaveTextContent("Verify and install");
    expect(container.querySelectorAll("details ol li")).toHaveLength(3);
    expect(container.querySelector("details code")).toHaveTextContent(app.android.sha256);
    expect(container.querySelector(".ds-card")).not.toBeNull();
    expect(container.querySelectorAll("[title]")).toHaveLength(0);
  });

  it("shows the iPhone hint only on iOS", () => {
    const { unmount } = render(<AppDownloadCard />);
    expect(screen.queryByText(/iPhone: in Safari/)).toBeNull();
    unmount();

    Object.defineProperty(navigator, "userAgent", { value: IPHONE_UA, configurable: true });
    render(<AppDownloadCard />);
    expect(screen.getByText(/iPhone: in Safari, Share → Add to Home Screen/)).toBeInTheDocument();
  });

  it("renders nothing when running as an installed app (standalone)", () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true });
    const { container } = render(<AppDownloadCard />);
    expect(container).toBeEmptyDOMElement();
  });

  it("uses the Uzbek copy by default language", async () => {
    await act(() => i18n.changeLanguage("uz"));
    render(<AppDownloadCard />);
    expect(screen.getByRole("heading", { name: "GovBot Android uchun" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /APK yuklab olish · 2\.0 · 50 MB/ })).toBeInTheDocument();
  });
});
