import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Open/close state for popups (menus, panels). Closes on Escape and on a press outside the
 * root element, and returns focus to the trigger when closed from the keyboard.
 * Attach `rootRef` to the wrapper holding trigger + popup, `triggerRef` to the trigger.
 */
export default function useDisclosure() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);

  const close = useCallback((returnFocus = true) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);
  const toggle = useCallback(() => setOpen((v) => !v), []);

  useEffect(() => {
    if (!open) return undefined;
    const onPress = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onPress);
    document.addEventListener("touchstart", onPress);
    return () => {
      document.removeEventListener("mousedown", onPress);
      document.removeEventListener("touchstart", onPress);
    };
  }, [open]);

  /** keydown handler for the popup element: Escape closes and refocuses the trigger. */
  const onKeyDown = useCallback(
    (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        close(true);
      }
    },
    [close],
  );

  return { open, toggle, close, rootRef, triggerRef, onKeyDown };
}
