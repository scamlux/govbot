// Smoke test for the split admin page: every section must mount without a ReferenceError
// (a missing import after moving a panel into its own module only shows up at render time).
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import i18n from "../../i18n";

// Every admin API call stays pending, so panels render their initial (loading) state and the
// test does not depend on response shapes.
vi.mock("../../api/endpoints", () => {
  const pending = () => new Promise(() => {});
  const adminApi = new Proxy({}, { get: () => pending });
  return { adminApi };
});
vi.mock("../../auth/AuthContext", () => ({ useAuth: () => ({ user: { email: "a@b.c", is_staff: true } }) }));

import Admin from "../Admin";
import { SECTIONS } from "./constants";

afterEach(cleanup);

describe("Admin page", () => {
  it("mounts every section without a render error", async () => {
    await i18n.changeLanguage("en");
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <MemoryRouter>
        <Admin />
      </MemoryRouter>
    );
    const nav = screen.getByRole("navigation");
    const buttons = nav.querySelectorAll("button");
    expect(buttons).toHaveLength(SECTIONS.length);
    for (const button of buttons) {
      fireEvent.click(button);
      expect(button).toHaveAttribute("aria-current");
    }
    const renderErrors = errors.mock.calls.filter((args) =>
      args.some((a) => a instanceof Error || /is not defined|ReferenceError/.test(String(a)))
    );
    errors.mockRestore();
    expect(renderErrors).toEqual([]);
  });
});
