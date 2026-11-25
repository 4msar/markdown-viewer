import { Check, Ellipsis, type LucideIcon } from "lucide-react";
import { useRef, useState } from "react";
import { useDismiss } from "../hooks/useDismiss.ts";
import { IconButton } from "./IconButton.tsx";

export type MoreMenuItem = {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  /** Set for on/off items. */
  checked?: boolean;
  disabled?: boolean;
  danger?: boolean;
};

/** Overflow menu for actions that do not fit the toolbar on small screens. */
export function MoreMenu({ items }: { items: MoreMenuItem[] }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useDismiss(open, () => setOpen(false), rootRef);

  return (
    <div ref={rootRef} className="relative">
      <IconButton
        icon={Ellipsis}
        label="More actions"
        active={open}
        toggle
        onClick={() => setOpen(!open)}
      />
      {open && (
        <div
          role="menu"
          aria-label="More actions"
          className="absolute top-full right-0 z-30 mt-1.5 flex w-64 max-w-[calc(100vw-1rem)] flex-col rounded-lg border border-zinc-200 bg-white p-1 text-sm shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
        >
          {items.map(({ label, icon: Icon, onSelect, checked, disabled, danger }) => (
            <button
              key={label}
              type="button"
              role={checked === undefined ? "menuitem" : "menuitemcheckbox"}
              aria-checked={checked}
              disabled={disabled}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setOpen(false);
                onSelect();
              }}
              className={`flex min-h-10 items-center gap-2.5 rounded-md px-2.5 text-left focus-visible:outline-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-40 ${
                danger
                  ? "text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                  : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
              }`}
            >
              <Icon size={16} aria-hidden="true" className="shrink-0" />
              <span className="flex-1">{label}</span>
              {checked && <Check size={16} aria-hidden="true" className="shrink-0 text-blue-600" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
