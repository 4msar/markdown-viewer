import { Moon, Sun } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { Theme } from "./Toolbar.tsx";
import { IconButton } from "./IconButton.tsx";

type ThemeToggleProps = {
  theme: Theme;
  /** Receives the button centre so the theme change can spread out from it. */
  onToggle: (origin: { x: number; y: number }) => void;
};

export function ThemeToggle({ theme, onToggle }: ThemeToggleProps) {
  const dark = theme === "dark";
  const Icon = dark ? Sun : Moon;

  return (
    <IconButton
      label={dark ? "Switch to light theme" : "Switch to dark theme"}
      onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        onToggle({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
      }}
    >
      <span className="relative inline-flex size-[17px] items-center justify-center overflow-hidden">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span
            key={theme}
            className="absolute inset-0 inline-flex items-center justify-center"
            initial={{ y: dark ? 18 : -18, rotate: dark ? -90 : 90, opacity: 0, scale: 0.6 }}
            animate={{ y: 0, rotate: 0, opacity: 1, scale: 1 }}
            exit={{ y: dark ? -18 : 18, rotate: dark ? 90 : -90, opacity: 0, scale: 0.6 }}
            transition={{ type: "spring", duration: 0.45, bounce: 0.25 }}
          >
            <Icon size={17} strokeWidth={2} aria-hidden="true" />
          </motion.span>
        </AnimatePresence>
      </span>
    </IconButton>
  );
}
