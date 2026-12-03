import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";

import i18n from "../i18n";
import WakingSpinner, { WAKING_DELAY_MS } from "./WakingSpinner";

beforeEach(async () => {
  vi.useFakeTimers();
  await act(() => i18n.changeLanguage("uz"));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("WakingSpinner", () => {
  it("shows the plain loading label before 3 seconds", () => {
    render(<WakingSpinner />);
    act(() => vi.advanceTimersByTime(WAKING_DELAY_MS - 1));
    expect(screen.queryByText(/Server uyg'onmoqda/)).toBeNull();
  });

  it("explains the cold start after 3 seconds", () => {
    render(<WakingSpinner />);
    act(() => vi.advanceTimersByTime(WAKING_DELAY_MS));
    expect(screen.getByText("Server uyg'onmoqda — taxminan 30 soniya")).toBeInTheDocument();
  });
});
