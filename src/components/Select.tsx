import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Button";
import { icons } from "../icons";

type Glyph = keyof typeof icons;
export type SelectOption = {
  value: string;
  label: string;
  short?: string;
  icon?: Glyph;
};

type Props = {
  id?: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  label: string;
  icon?: Glyph;
  variant?: "field" | "chip" | "compact";
  active?: boolean;
  disabled?: boolean;
  className?: string;
  action?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyLabel?: string;
};

export function Select({
  id,
  value,
  options,
  onChange,
  label,
  icon,
  variant = "field",
  active = false,
  disabled = false,
  className = "",
  action,
  searchable = false,
  searchPlaceholder,
  emptyLabel,
}: Props) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [query, setQuery] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const closeTimer = useRef<number | null>(null);
  const closingRef = useRef(false);
  const baseId = useId().replace(/:/g, "");
  const listId = `${baseId}-list`;
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const selected = options[selectedIndex] ?? options[0];
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!searchable || !q) return options;
    return options.filter((option) =>
      `${option.label} ${option.short ?? ""} ${option.value}`
        .toLowerCase()
        .includes(q),
    );
  }, [options, query, searchable]);
  const activeOption = filtered.length
    ? Math.min(activeIndex, filtered.length - 1)
    : -1;

  const clearTimer = useCallback(() => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, []);

  const finishClose = useCallback(() => {
    const el = popoverRef.current;
    if (el?.matches(":popover-open")) el.hidePopover();
    closingRef.current = false;
    setClosing(false);
    setOpen(false);
    setQuery("");
  }, []);

  const requestClose = useCallback(
    (restoreFocus = true) => {
      if (!open || closingRef.current) return;
      closingRef.current = true;
      setClosing(true);
      if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
      clearTimer();
      closeTimer.current = window.setTimeout(finishClose, 150);
    },
    [open, clearTimer, finishClose],
  );

  function openMenu() {
    if (disabled) return;
    clearTimer();
    closingRef.current = false;
    setClosing(false);
    setQuery("");
    setActiveIndex(selectedIndex);
    setOpen(true);
  }

  function choose(next: string) {
    onChange(next);
    requestClose(true);
  }

  useLayoutEffect(() => {
    if (!open || closing) return;
    const el = popoverRef.current;
    const trigger = triggerRef.current;
    if (!el || !trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const minWidth =
      variant === "chip" ? 196 : variant === "compact" ? 168 : 270;
    const width = Math.min(
      vw - 16,
      Math.max(rect.width, Math.min(minWidth, vw - 16)),
    );
    const maxHeight = Math.min(320, vh - 16);
    el.style.width = width + "px";
    el.style.maxHeight = maxHeight + "px";
    el.style.left = "0px";
    el.style.top = "0px";
    if (!el.matches(":popover-open")) el.showPopover();
    const height = el.offsetHeight || Math.min(el.scrollHeight, maxHeight);
    const spaceBelow = vh - rect.bottom - 10;
    const spaceAbove = rect.top - 10;
    const above = spaceBelow < height && spaceAbove > spaceBelow;
    el.classList.toggle("above", above);
    let top = above
      ? Math.max(8, rect.top - height - 6)
      : rect.bottom + 6;
    if (top + height > vh - 8) top = Math.max(8, vh - height - 8);
    let left = rect.left;
    if (left + width > vw - 8) left = vw - width - 8;
    left = Math.max(8, left);
    el.style.left = left + "px";
    el.style.top = top + "px";
  }, [open, closing, variant, filtered.length, query]);

  useLayoutEffect(() => {
    if (!open || closing) return;
    const menu = popoverRef.current;
    const option = menu?.querySelectorAll<HTMLElement>('[role="option"]')[activeOption];
    if (!menu || !option) return;
    const search = searchRef.current?.closest<HTMLElement>(".select-search");
    const header = search ? search.offsetTop + search.offsetHeight : 0;
    const top = option.offsetTop;
    const bottom = top + option.offsetHeight;
    const visibleTop = menu.scrollTop + header;
    const visibleBottom = menu.scrollTop + menu.clientHeight;
    if (top < visibleTop + 4)
      menu.scrollTop = Math.max(0, top - header - 4);
    else if (bottom > visibleBottom - 4)
      menu.scrollTop = bottom - menu.clientHeight + 4;
  }, [activeOption, open, closing, filtered.length]);

  useLayoutEffect(() => {
    if (!open || closing || !searchable) return;
    searchRef.current?.focus({ preventScroll: true });
  }, [open, closing, searchable]);

  useEffect(() => {
    if (!open || closing) return;
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      )
        return;
      requestClose(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        requestClose(true);
      }
    };
    const onResize = () => requestClose(false);
    const onScroll = (e: Event) => {
      if (popoverRef.current?.contains(e.target as Node)) return;
      requestClose(false);
    };
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, closing, requestClose]);

  useEffect(
    () => () => {
      clearTimer();
      const el = popoverRef.current;
      if (el?.matches(":popover-open")) el.hidePopover();
    },
    [clearTimer],
  );

  function onTriggerKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (!open || closing) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        openMenu();
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filtered.length)
        setActiveIndex(Math.min(filtered.length - 1, activeOption + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex(Math.max(0, activeOption - 1));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActiveIndex(filtered.length - 1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (filtered[activeOption]) choose(filtered[activeOption].value);
    } else if (e.key === "Escape") {
      e.preventDefault();
      requestClose(true);
    } else if (e.key === "Tab") {
      requestClose(false);
    }
  }

  function onSearchKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filtered.length)
        setActiveIndex(Math.min(filtered.length - 1, activeOption + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex(Math.max(0, activeOption - 1));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActiveIndex(filtered.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filtered[activeOption]) choose(filtered[activeOption].value);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      requestClose(true);
    } else if (e.key === "Tab") {
      requestClose(false);
    }
  }

  const triggerClass = [
    "select-trigger",
    `select-${variant}`,
    open && !closing ? "open" : "",
    active ? "active" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  const menuClass = [
    "select-menu",
    `select-${variant}`,
    closing ? "closing" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const portalTarget =
    triggerRef.current?.closest("dialog[open]") ?? document.body;

  return (
    <>
      <button
        type="button"
        ref={triggerRef}
        id={id}
        className={triggerClass}
        disabled={disabled}
        data-action={action}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open && !closing}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={
          open && !closing && activeOption >= 0
            ? `${baseId}-opt-${activeOption}`
            : undefined
        }
        aria-label={`${label}: ${selected?.label ?? ""}`}
        onClick={() => (open ? requestClose() : openMenu())}
        onKeyDown={onTriggerKeyDown}
      >
        {icon && (
          <span className="select-leading">
            <Icon name={icon} />
          </span>
        )}
        <span className="select-value">
          {selected?.short ?? selected?.label ?? ""}
        </span>
        <span className="select-caret">
          <Icon name="arrow-down-s" />
        </span>
      </button>
      {open &&
        createPortal(
          <div
            ref={popoverRef}
            id={listId}
            popover="manual"
            role="listbox"
            aria-label={label}
            className={menuClass}
            onMouseDown={(e) => {
              if (e.target instanceof HTMLInputElement) return;
              e.preventDefault();
            }}
          >
            {searchable && (
              <div className="select-search">
                <Icon name="search" />
                <input
                  ref={searchRef}
                  type="text"
                  role="searchbox"
                  aria-label={searchPlaceholder ?? label}
                  aria-controls={listId}
                  aria-activedescendant={
                    activeOption >= 0
                      ? `${baseId}-opt-${activeOption}`
                      : undefined
                  }
                  placeholder={searchPlaceholder ?? label}
                  value={query}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={onSearchKeyDown}
                />
              </div>
            )}
            {filtered.length ? (
              filtered.map((option, i) => {
                const isSelected = option.value === value;
                return (
                  <button
                    key={option.value}
                    id={`${baseId}-opt-${i}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    tabIndex={-1}
                    className={
                      "select-option" +
                      (isSelected ? " selected" : "") +
                      (i === activeOption ? " active" : "")
                    }
                    onClick={() => choose(option.value)}
                    onPointerEnter={() => setActiveIndex(i)}
                  >
                    <span className="select-option-label">
                      {option.icon && (
                        <span className="select-option-icon">
                          <Icon name={option.icon} />
                        </span>
                      )}
                      {option.label}
                    </span>
                    {isSelected && (
                      <span className="select-option-check">
                        <Icon name="check" />
                      </span>
                    )}
                  </button>
                );
              })
            ) : (
              <div className="select-empty">{emptyLabel ?? "—"}</div>
            )}
          </div>,
          portalTarget,
        )}
    </>
  );
}
