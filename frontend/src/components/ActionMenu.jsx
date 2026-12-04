import { useEffect, useRef } from "react";
import useDisclosure from "../hooks/useDisclosure";
import Icon from "./Icon";

const isExternal = (href) => /^https?:\/\//i.test(href);

/**
 * Overflow menu (children replace the default icon in the trigger, e.g. an avatar) ("⋯"). items: [{ id, label, icon?, onSelect?, href?, danger? }].
 * Trigger has aria-haspopup="menu"; popup role="menu"; arrows / Home / End move focus,
 * Escape closes and returns focus, click outside closes.
 */
export default function ActionMenu({
  label,
  icon = "more",
  items,
  align = "end",
  className = "",
  children,
}) {
  const { open, toggle, close, rootRef, triggerRef, onKeyDown } = useDisclosure();
  const itemRefs = useRef([]);

  useEffect(() => {
    if (open) itemRefs.current[0]?.focus();
  }, [open]);

  const focusAt = (index) => {
    const count = items.length;
    itemRefs.current[(index + count) % count]?.focus();
  };

  const handleKeys = (event, index) => {
    if (event.key === "ArrowDown") focusAt(index + 1);
    else if (event.key === "ArrowUp") focusAt(index - 1);
    else if (event.key === "Home") focusAt(0);
    else if (event.key === "End") focusAt(items.length - 1);
    else if (event.key === "Tab") close(false);
    else return;
    if (event.key !== "Tab") event.preventDefault();
  };

  const select = (item) => {
    close(!item.href);
    item.onSelect?.(item);
  };

  const renderItem = (item, index) => {
    const cls = `ds-menu-item${item.danger ? " ds-menu-item--danger" : ""}`;
    const common = {
      role: "menuitem",
      tabIndex: -1,
      className: cls,
      ref: (el) => {
        itemRefs.current[index] = el;
      },
      onKeyDown: (e) => handleKeys(e, index),
    };
    const inner = (
      <>
        {item.icon && <Icon name={item.icon} size={18} />}
        <span>{item.label}</span>
      </>
    );
    if (item.href) {
      const external = isExternal(item.href);
      return (
        <a
          key={item.id}
          {...common}
          href={item.href}
          {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          onClick={() => select(item)}
        >
          {inner}
        </a>
      );
    }
    return (
      <button key={item.id} type="button" {...common} onClick={() => select(item)}>
        {inner}
      </button>
    );
  };

  return (
    <div className={`ds-menu-wrap ${className}`.trim()} ref={rootRef}>
      <button
        type="button"
        ref={triggerRef}
        className="ds-btn ds-btn--icon ds-btn--ghost"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={toggle}
      >
        {children ?? <Icon name={icon} size={20} />}
      </button>
      {open && (
        <div
          role="menu"
          aria-label={label}
          className={`ds-menu ds-menu--${align}`}
          onKeyDown={onKeyDown}
        >
          {items.map(renderItem)}
        </div>
      )}
    </div>
  );
}
