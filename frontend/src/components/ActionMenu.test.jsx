import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import ActionMenu from "./ActionMenu";

afterEach(() => cleanup());

function setup(extra = {}) {
  const onCopy = vi.fn();
  const items = [
    { id: "copy", label: "Copy", icon: "copy", onSelect: onCopy },
    { id: "site", label: "Site", href: "https://example.org/x" },
    { id: "local", label: "Local", href: "/privacy" },
    { id: "del", label: "Delete", danger: true, onSelect: vi.fn() },
  ];
  render(
    <div>
      <button type="button">outside</button>
      <ActionMenu label="More" icon="more" items={items} {...extra} />
    </div>,
  );
  return { onCopy, items };
}

describe("ActionMenu", () => {
  it("renders a closed trigger with menu semantics", () => {
    setup();
    const trigger = screen.getByRole("button", { name: "More" });
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("opens, lists menuitems and focuses the first", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    const items = screen.getAllByRole("menuitem");
    expect(items).toHaveLength(4);
    expect(items[0]).toHaveFocus();
    expect(screen.getByRole("button", { name: "More" })).toHaveAttribute("aria-expanded", "true");
  });

  it("moves focus with arrows, Home and End", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    const items = screen.getAllByRole("menuitem");
    fireEvent.keyDown(items[0], { key: "ArrowDown" });
    expect(items[1]).toHaveFocus();
    fireEvent.keyDown(items[1], { key: "End" });
    expect(items[3]).toHaveFocus();
    fireEvent.keyDown(items[3], { key: "ArrowDown" });
    expect(items[0]).toHaveFocus();
    fireEvent.keyDown(items[0], { key: "ArrowUp" });
    expect(items[3]).toHaveFocus();
    fireEvent.keyDown(items[3], { key: "Home" });
    expect(items[0]).toHaveFocus();
  });

  it("closes on Escape and returns focus to the trigger", () => {
    setup();
    const trigger = screen.getByRole("button", { name: "More" });
    fireEvent.click(trigger);
    fireEvent.keyDown(screen.getAllByRole("menuitem")[0], { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("closes on outside click", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.mouseDown(screen.getByRole("button", { name: "outside" }));
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("calls onSelect and closes", () => {
    const { onCopy } = setup();
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy" }));
    expect(onCopy).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("renders href items as links, external in a new tab", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    const ext = screen.getByRole("menuitem", { name: "Site" });
    expect(ext.tagName).toBe("A");
    expect(ext).toHaveAttribute("target", "_blank");
    expect(ext).toHaveAttribute("rel", expect.stringContaining("noopener"));
    const local = screen.getByRole("menuitem", { name: "Local" });
    expect(local.tagName).toBe("A");
    expect(local).not.toHaveAttribute("target");
  });

  it("marks danger items", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    expect(screen.getByRole("menuitem", { name: "Delete" })).toHaveClass("ds-menu-item--danger");
  });
});
