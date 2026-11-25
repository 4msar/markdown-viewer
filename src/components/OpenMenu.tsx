import { FileUp, FolderOpen, Globe, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { IconButton } from "./IconButton.tsx";

type OpenMenuProps = {
  onOpenDevice: () => void;
  /** Resolves true when the document was opened, so the menu can close. */
  onOpenUrl: (url: string) => Promise<boolean>;
};

export function OpenMenu({ onOpenDevice, onOpenUrl }: OpenMenuProps) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!url.trim() || loading) return;
    setLoading(true);
    const done = await onOpenUrl(url.trim());
    setLoading(false);
    if (done) {
      setUrl("");
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <IconButton
        icon={FolderOpen}
        label="Open file"
        active={open}
        toggle
        onClick={() => setOpen(!open)}
      />
      {open && (
        <div
          role="dialog"
          aria-label="Open file"
          className="absolute top-full left-0 z-30 mt-1.5 flex w-80 max-w-[calc(100vw-1rem)] flex-col gap-1 rounded-lg border border-zinc-200 bg-white p-1.5 text-sm shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
        >
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenDevice();
            }}
            className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-blue-500 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <FileUp size={16} aria-hidden="true" />
            From device (.md, .txt)
          </button>
          <div aria-hidden="true" className="mx-1 h-px bg-zinc-200 dark:bg-zinc-700" />
          <form onSubmit={submit} className="flex flex-col gap-1.5 px-2 py-1.5">
            <label
              htmlFor="open-url"
              className="flex items-center gap-2 text-zinc-700 dark:text-zinc-200"
            >
              <Globe size={16} aria-hidden="true" />
              From URL
            </label>
            <div className="flex gap-1.5">
              <input
                ref={inputRef}
                id="open-url"
                type="url"
                inputMode="url"
                required
                placeholder="https://…/README.md"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-2 py-1 text-zinc-900 placeholder:text-zinc-400 focus:outline-2 focus:outline-blue-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1 rounded-md bg-zinc-900 px-2.5 py-1 font-medium text-white hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
              >
                {loading && <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />}
                Open
              </button>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              GitHub, GitLab and Gist page links are turned into raw links. Other servers must allow
              cross-site requests.
            </p>
          </form>
        </div>
      )}
    </div>
  );
}
