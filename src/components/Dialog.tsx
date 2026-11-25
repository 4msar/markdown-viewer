import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  type DialogApi,
  DialogContext,
  type PromptValues,
  type Request,
} from "../hooks/useDialog.ts";

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function DialogProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Request | null>(null);
  const queue = useRef<Request[]>([]);

  const enqueue = useCallback((next: Request) => {
    setRequest((current) => {
      if (current) {
        queue.current.push(next);
        return current;
      }
      return next;
    });
  }, []);

  const api = useMemo<DialogApi>(
    () => ({
      confirm: (options) =>
        new Promise<boolean>((resolve) => enqueue({ kind: "confirm", options, resolve })),
      prompt: (options) =>
        new Promise<PromptValues | null>((resolve) =>
          enqueue({ kind: "prompt", options, resolve }),
        ),
    }),
    [enqueue],
  );

  const settle = (value: PromptValues | null) => {
    if (!request) return;
    if (request.kind === "confirm") request.resolve(value !== null);
    else request.resolve(value);
    setRequest(queue.current.shift() ?? null);
  };

  return (
    <DialogContext value={api}>
      {children}
      <AnimatePresence>
        {request && (
          <DialogView
            key={request.options.title + request.kind}
            request={request}
            onSettle={settle}
          />
        )}
      </AnimatePresence>
    </DialogContext>
  );
}

function DialogView({
  request,
  onSettle,
}: {
  request: Request;
  /** null means cancelled; a confirm dialog accepts with an empty record. */
  onSettle: (value: PromptValues | null) => void;
}) {
  const { options } = request;
  const titleId = useId();
  const messageId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fieldId = useId();
  const confirmRef = useRef<HTMLButtonElement>(null);
  const fields = request.kind === "prompt" ? request.options.fields : [];
  const [values, setValues] = useState<PromptValues>(() =>
    Object.fromEntries(fields.map((field) => [field.name, field.defaultValue ?? ""])),
  );

  // Focus the first useful control; give focus back to the opener when closed.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    if (inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    } else {
      confirmRef.current?.focus();
    }
    return () => opener?.focus?.({ preventScroll: true });
  }, []);

  const cancel = () => onSettle(null);
  const accept = () => onSettle(values);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      cancel();
      return;
    }
    if (event.key !== "Tab" || !panelRef.current) return;
    // Keep Tab inside the dialog.
    const items = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = items[0];
    const last = items.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4"
      onKeyDown={onKeyDown}
    >
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 bg-zinc-950/40 backdrop-blur-[2px] dark:bg-black/60"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        onClick={cancel}
      />
      <motion.div
        ref={panelRef}
        role={request.kind === "confirm" ? "alertdialog" : "dialog"}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={options.message ? messageId : undefined}
        className="relative w-full max-w-md rounded-xl border border-zinc-200 bg-white p-5 text-zinc-900 shadow-2xl dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 4, transition: { duration: 0.12, ease: "easeIn" } }}
        transition={{ type: "spring", duration: 0.32, bounce: 0.18 }}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            accept();
          }}
        >
          <h2 id={titleId} className="text-base font-semibold">
            {options.title}
          </h2>
          {options.message && (
            <p
              id={messageId}
              className="mt-1.5 text-sm break-words text-zinc-600 dark:text-zinc-400"
            >
              {options.message}
            </p>
          )}
          {fields.map((field, index) => (
            <div key={field.name} className="mt-4 flex flex-col gap-1.5">
              <label
                htmlFor={`${fieldId}-${field.name}`}
                className="text-sm font-medium text-zinc-700 dark:text-zinc-300"
              >
                {field.label}
              </label>
              <input
                ref={index === 0 ? inputRef : undefined}
                id={`${fieldId}-${field.name}`}
                type={field.type ?? "text"}
                autoComplete="off"
                placeholder={field.placeholder}
                value={values[field.name] ?? ""}
                onChange={(event) =>
                  setValues((current) => ({ ...current, [field.name]: event.target.value }))
                }
                className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-base text-zinc-900 md:text-sm placeholder:text-zinc-400 focus:outline-2 focus:outline-blue-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          ))}
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={cancel}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-500 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {options.cancelLabel ?? "Cancel"}
            </button>
            <button
              ref={confirmRef}
              type="submit"
              className={`rounded-md px-3 py-1.5 text-sm font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-500 ${
                options.danger
                  ? "bg-red-600 hover:bg-red-700"
                  : "bg-zinc-900 hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
              }`}
            >
              {options.confirmLabel ?? "OK"}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
