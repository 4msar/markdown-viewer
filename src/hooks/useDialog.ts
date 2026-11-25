import { createContext, useContext } from "react";

type BaseOptions = {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Styles the confirm button as destructive. */
  danger?: boolean;
};

export type ConfirmOptions = BaseOptions;

export type PromptField = {
  name: string;
  label: string;
  defaultValue?: string;
  placeholder?: string;
  type?: "text" | "url";
};

export type PromptOptions = BaseOptions & { fields: PromptField[] };

export type PromptValues = Record<string, string>;

export type Request =
  | { kind: "confirm"; options: ConfirmOptions; resolve: (value: boolean) => void }
  | { kind: "prompt"; options: PromptOptions; resolve: (value: PromptValues | null) => void };

export type DialogApi = {
  /** Resolves true when confirmed, false when cancelled. */
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  /** Resolves the entered values by field name, or null when cancelled. */
  prompt: (options: PromptOptions) => Promise<PromptValues | null>;
};

export const DialogContext = createContext<DialogApi | null>(null);

export function useDialog(): DialogApi {
  const api = useContext(DialogContext);
  if (!api) throw new Error("useDialog must be used inside <DialogProvider>");
  return api;
}
