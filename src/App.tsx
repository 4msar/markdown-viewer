import { EditorContent } from "@tiptap/react";
import { FileDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { flushSync } from "react-dom";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";

import type { ExportFormat } from "./components/ExportMenu.tsx";
import { Toolbar, type Layout, type Theme } from "./components/Toolbar.tsx";
import { useDialog } from "./hooks/useDialog.ts";
import { useFileDrop } from "./hooks/useFileDrop.ts";
import { useMarkdownEditor } from "./hooks/useMarkdownEditor.ts";
import { usePersistentState } from "./hooks/usePersistentState.ts";
import { useScrollSync } from "./hooks/useScrollSync.ts";
import { buildHtmlDocument, downloadFile, safeFileName } from "./lib/exportFile.ts";
import { FILE_ACCEPT, type ImportResult, importFile, importFromUrl } from "./lib/importFile.ts";
import { readLaunchParams, withoutLaunchParams } from "./lib/launchParams.ts";
import { renderMarkdown } from "./lib/renderMarkdown.ts";
import { SAMPLE_MARKDOWN } from "./lib/sample.ts";

const systemTheme = (): Theme =>
  window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

/** Below Tailwind's `md` breakpoint. */
const MOBILE_MAX_WIDTH = 767;

const PANE = "min-h-0 min-w-0 overflow-auto bg-white dark:bg-zinc-950";

export default function App() {
  const [markdown, setMarkdown] = usePersistentState("mdv:doc", SAMPLE_MARKDOWN);
  const [layout, setLayout] = usePersistentState<Layout>("mdv:layout", "split");
  // In side-by-side, the left pane can show raw markdown instead of the rich editor.
  const [splitRaw, setSplitRaw] = usePersistentState("mdv:splitRaw", false);
  // In side-by-side, scrolling one pane scrolls the other.
  const [scrollLock, setScrollLock] = usePersistentState("mdv:scrollLock", false);
  const [theme, setTheme] = usePersistentState<Theme>("mdv:theme", systemTheme);
  const [fileName, setFileName] = usePersistentState("mdv:name", "document");
  const [notice, setNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorPaneRef = useRef<HTMLElement>(null);
  const sourceRef = useRef<HTMLTextAreaElement>(null);
  const previewPaneRef = useRef<HTMLElement>(null);

  const dialog = useDialog();
  const editor = useMarkdownEditor(markdown, setMarkdown);
  const previewHtml = useMemo(() => renderMarkdown(markdown), [markdown]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  /** Replaces the document with an import result. Returns whether it was applied. */
  const loadDocument = async (result: ImportResult, source: string): Promise<boolean> => {
    if (!result.ok) {
      setNotice(result.error);
      return false;
    }
    // Nothing worth keeping: empty, the untouched sample, or already this content.
    const replaceable =
      markdown.trim() === "" ||
      markdown.trim() === result.text.trim() ||
      renderMarkdown(markdown) === renderMarkdown(SAMPLE_MARKDOWN);
    if (
      !replaceable &&
      !(await dialog.confirm({
        title: "Replace the current document?",
        message: `Your current document will be replaced with "${source}". This cannot be undone.`,
        confirmLabel: "Replace",
        danger: true,
      }))
    ) {
      return false;
    }
    editor.commands.setContent(result.text, { contentType: "markdown" });
    setMarkdown(editor.getMarkdown());
    setFileName(result.name);
    return true;
  };

  const openFile = async (file: File) => loadDocument(await importFile(file), file.name);

  const openUrl = async (url: string) => loadDocument(await importFromUrl(url), url);

  // Open `?open=<url>` or `?text=<markdown>` once on startup.
  const launched = useRef(false);
  useEffect(() => {
    if (launched.current) return;
    launched.current = true;
    const request = readLaunchParams(window.location.search);
    if (!request) return;
    // Drop the params first so a reload or a later edit does not reopen them.
    window.history.replaceState(
      window.history.state,
      "",
      withoutLaunchParams(window.location.href),
    );
    if (request.kind === "error") setNotice(request.error);
    else if (request.kind === "url") void openUrl(request.url);
    else
      void loadDocument({ ok: true, name: "document", text: request.text }, "the text in the link");
    // Runs once on mount by design.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dragging = useFileDrop((file) => void openFile(file));

  /** Raw edits only reach the rich editor when it is needed again. */
  const syncEditorFromSource = () => {
    editor.commands.setContent(markdown, { contentType: "markdown", emitUpdate: false });
  };

  const isRaw = (l: Layout, raw: boolean) => l === "source" || (l === "split" && raw);
  const rawActive = isRaw(layout, splitRaw);

  useScrollSync(
    scrollLock && layout === "split",
    rawActive ? sourceRef : editorPaneRef,
    previewPaneRef,
  );

  const applyView = (nextLayout: Layout, nextSplitRaw: boolean) => {
    if (rawActive && !isRaw(nextLayout, nextSplitRaw)) syncEditorFromSource();
    if (nextLayout !== layout) setLayout(nextLayout);
    if (nextSplitRaw !== splitRaw) setSplitRaw(nextSplitRaw);
  };

  // Side by side is cramped on phones: show one pane there, and bring side by side
  // back when the screen widens again if we were the ones who switched it off.
  const autoSingled = useRef(false);
  const onScreenSize = useEffectEvent((narrow: boolean) => {
    if (narrow && layout === "split") {
      autoSingled.current = true;
      applyView(splitRaw ? "source" : "editor", splitRaw);
    } else if (!narrow && autoSingled.current) {
      autoSingled.current = false;
      if (layout === (splitRaw ? "source" : "editor")) applyView("split", splitRaw);
    }
  });
  useEffect(() => {
    const query = window.matchMedia(`(max-width: ${MOBILE_MAX_WIDTH}px)`);
    onScreenSize(query.matches);
    const onChange = (event: MediaQueryListEvent) => onScreenSize(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  const exportAs = (format: ExportFormat) => {
    const name = safeFileName(fileName);
    if (rawActive) syncEditorFromSource();
    const current = editor.getMarkdown();
    if (format === "md") {
      downloadFile(`${name}.md`, current, "text/markdown");
    } else if (format === "html") {
      downloadFile(`${name}.html`, buildHtmlDocument(name, renderMarkdown(current)), "text/html");
    } else if (format === "txt") {
      downloadFile(`${name}.txt`, editor.getText({ blockSeparator: "\n\n" }), "text/plain");
    } else {
      // Print the preview on a light page whatever the current theme.
      setMarkdown(current);
      const root = document.documentElement;
      const wasDark = root.classList.contains("dark");
      root.classList.remove("dark");
      window.print();
      root.classList.toggle("dark", wasDark);
    }
  };

  const clearDocument = async () => {
    if (markdown.trim() === "") return;
    const ok = await dialog.confirm({
      title: "Clear the whole document?",
      message: "Everything in the editor will be removed. This cannot be undone.",
      confirmLabel: "Clear",
      danger: true,
    });
    if (!ok) return;
    editor.commands.clearContent(true);
    setMarkdown("");
    setFileName("document");
  };

  /** Switches theme with a circular reveal from the toggle where the browser supports it. */
  const toggleTheme = ({ x, y }: { x: number; y: number }) => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    const apply = () => {
      document.documentElement.classList.toggle("dark", next === "dark");
      flushSync(() => setTheme(next));
    };
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || reduce) {
      apply();
      return;
    }
    const radius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );
    const transition = document.startViewTransition(apply);
    void transition.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        {
          duration: 520,
          easing: "cubic-bezier(0.4, 0, 0.2, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    });
  };

  const showEditor = layout === "editor" || (layout === "split" && !splitRaw);
  const showPreview = layout === "split" || layout === "preview";

  return (
    <div className="print-root flex h-full flex-col bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <Toolbar
        editor={editor}
        layout={layout}
        onLayoutChange={(next) => applyView(next, splitRaw)}
        splitRaw={splitRaw}
        onToggleSplitRaw={() => applyView(layout, !splitRaw)}
        scrollLock={scrollLock}
        onToggleScrollLock={() => setScrollLock(!scrollLock)}
        theme={theme}
        onToggleTheme={toggleTheme}
        onImport={() => fileInputRef.current?.click()}
        onOpenUrl={openUrl}
        onExport={exportAs}
        onClear={() => void clearDocument()}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept={FILE_ACCEPT}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void openFile(file);
        }}
      />

      <main
        className={`print-root grid min-h-0 flex-1 ${
          layout === "split" ? "grid-rows-2 md:grid-cols-2 md:grid-rows-1" : "grid-cols-1"
        }`}
      >
        {/* Stays mounted in every layout so undo history and selection survive. */}
        <section
          ref={editorPaneRef}
          aria-label="Editor"
          hidden={!showEditor}
          className={`no-print ${PANE} ${
            layout === "split"
              ? "border-b border-zinc-200 md:border-r md:border-b-0 dark:border-zinc-800"
              : ""
          }`}
        >
          <EditorContent
            editor={editor}
            className={`h-full ${layout === "editor" ? "mx-auto max-w-4xl" : ""}`}
          />
        </section>

        <section
          aria-label="Raw markdown"
          hidden={!rawActive}
          className={`no-print ${PANE} ${
            layout === "split"
              ? "border-b border-zinc-200 md:border-r md:border-b-0 dark:border-zinc-800"
              : ""
          }`}
        >
          <textarea
            ref={sourceRef}
            aria-label="Raw markdown source"
            value={markdown}
            onChange={(event) => setMarkdown(event.target.value)}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            className={`block h-full w-full resize-none ${layout === "source" ? "mx-auto max-w-4xl" : ""} bg-transparent px-4 py-4 font-mono text-base leading-relaxed md:px-6 md:py-5 md:text-sm outline-none`}
          />
        </section>

        <section
          ref={previewPaneRef}
          aria-label="Preview"
          hidden={!showPreview}
          className={`print-pane ${PANE}`}
        >
          <article
            className={`markdown-body prose prose-zinc dark:prose-invert px-4 py-4 md:px-6 md:py-5 ${
              layout === "preview" ? "mx-auto max-w-4xl" : "max-w-none"
            }`}
            // Sanitized by DOMPurify in renderMarkdown.
            dangerouslySetInnerHTML={{ __html: previewHtml }}
          />
        </section>
      </main>

      <AnimatePresence>
        {notice && (
          <motion.div
            key={notice}
            role="alert"
            className="no-print fixed bottom-4 left-1/2 z-40 rounded-lg bg-red-600 px-4 py-2 text-sm text-white shadow-lg"
            style={{ x: "-50%" }}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.15 } }}
            transition={{ type: "spring", duration: 0.35, bounce: 0.2 }}
          >
            {notice}
          </motion.div>
        )}
      </AnimatePresence>

      {dragging && (
        <div
          aria-hidden="true"
          className="no-print pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-blue-500/10"
        >
          <div className="rounded-2xl border-2 border-dashed border-blue-500 bg-white/90 p-10 text-blue-600 dark:bg-zinc-900/90 dark:text-blue-400">
            <FileDown size={56} strokeWidth={1.5} />
          </div>
        </div>
      )}
    </div>
  );
}
