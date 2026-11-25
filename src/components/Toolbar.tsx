import { type Editor, useEditorState } from "@tiptap/react";
import { useEffect, useRef } from "react";
import {
  BetweenHorizontalEnd,
  BetweenVerticalEnd,
  Bold,
  Code,
  CodeXml,
  Columns2,
  Eye,
  Grid2x2X,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link,
  List,
  ListOrdered,
  ListTodo,
  Lock,
  LockOpen,
  Minus,
  PencilLine,
  Pilcrow,
  Redo2,
  RemoveFormatting,
  SquareCode,
  Strikethrough,
  Table,
  TableColumnsSplit,
  TableRowsSplit,
  TextQuote,
  Trash2,
  Undo2,
} from "lucide-react";
import { ExportMenu, type ExportFormat } from "./ExportMenu.tsx";
import { type PromptValues, useDialog } from "../hooks/useDialog.ts";
import { IconButton, ToolbarDivider } from "./IconButton.tsx";
import { OpenMenu } from "./OpenMenu.tsx";
import { MoreMenu } from "./MoreMenu.tsx";
import { ThemeToggle } from "./ThemeToggle.tsx";

export type Layout = "split" | "editor" | "source" | "preview";
export type Theme = "light" | "dark";

type ToolbarProps = {
  editor: Editor;
  layout: Layout;
  onLayoutChange: (layout: Layout) => void;
  /** Side-by-side only: left pane shows raw markdown instead of the rich editor. */
  splitRaw: boolean;
  onToggleSplitRaw: () => void;
  /** Side-by-side only: both panes scroll together. */
  scrollLock: boolean;
  onToggleScrollLock: () => void;
  theme: Theme;
  onToggleTheme: (origin: { x: number; y: number }) => void;
  onImport: () => void;
  onOpenUrl: (url: string) => Promise<boolean>;
  onExport: (format: ExportFormat) => void;
  onClear: () => void;
};

type Prompt = ReturnType<typeof useDialog>["prompt"];

async function editLink(editor: Editor, prompt: Prompt) {
  const current = (editor.getAttributes("link").href as string | undefined) ?? "";
  const values = await prompt({
    title: current ? "Edit link" : "Add link",
    message: "Leave the URL empty to remove the link.",
    confirmLabel: "Save",
    fields: [
      { name: "href", label: "URL", type: "url", defaultValue: current, placeholder: "https://" },
    ],
  });
  if (!values) return;
  const url = values.href.trim();
  const chain = editor.chain().focus().extendMarkRange("link");
  if (url === "") chain.unsetLink().run();
  else chain.setLink({ href: url }).run();
}

async function editImage(editor: Editor, prompt: Prompt) {
  const current: Record<string, unknown> = editor.isActive("image")
    ? editor.getAttributes("image")
    : {};
  const currentSrc = typeof current.src === "string" ? current.src : "";
  const values: PromptValues | null = await prompt({
    title: currentSrc ? "Edit image" : "Insert image",
    confirmLabel: currentSrc ? "Save" : "Insert",
    fields: [
      {
        name: "src",
        label: "Image URL",
        type: "url",
        defaultValue: currentSrc,
        placeholder: "https://…/picture.png",
      },
      {
        name: "alt",
        label: "Alt text (describes the image)",
        defaultValue: typeof current.alt === "string" ? current.alt : "",
      },
    ],
  });
  const src = values?.src.trim();
  if (!values || !src) return;
  editor
    .chain()
    .focus()
    .setImage({ src, alt: values.alt.trim() || undefined })
    .run();
}

export function Toolbar({
  editor,
  layout,
  onLayoutChange,
  splitRaw,
  onToggleSplitRaw,
  scrollLock,
  onToggleScrollLock,
  theme,
  onToggleTheme,
  onImport,
  onOpenUrl,
  onExport,
  onClear,
}: ToolbarProps) {
  const { prompt } = useDialog();
  const formattingRef = useRef<HTMLDivElement>(null);

  // Fade the edges of the formatting row while more tools are scrolled out of view.
  useEffect(() => {
    const el = formattingRef.current;
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      el.toggleAttribute("data-fade-start", el.scrollLeft > 1);
      el.toggleAttribute("data-fade-end", el.scrollLeft < max - 1);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, []);
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
      h1: e.isActive("heading", { level: 1 }),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      paragraph: e.isActive("paragraph"),
      blockquote: e.isActive("blockquote"),
      codeBlock: e.isActive("codeBlock"),
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      strike: e.isActive("strike"),
      code: e.isActive("code"),
      link: e.isActive("link"),
      image: e.isActive("image"),
      bulletList: e.isActive("bulletList"),
      orderedList: e.isActive("orderedList"),
      taskList: e.isActive("taskList"),
      table: e.isActive("table"),
    }),
  });

  // Formatting only applies while the rich editor is on screen.
  const off = layout === "preview" || layout === "source" || (layout === "split" && splitRaw);
  const run = () => editor.chain().focus();

  return (
    <header className="no-print relative z-20 flex flex-wrap items-center gap-x-1 gap-y-1 md:gap-x-2 border-b border-zinc-200 bg-zinc-50 px-2 py-1.5 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="order-1 flex shrink-0 items-center gap-0.5">
        <OpenMenu onOpenDevice={onImport} onOpenUrl={onOpenUrl} />
        <ToolbarDivider className="hidden md:block" />
      </div>
      <div
        ref={formattingRef}
        role="toolbar"
        aria-label="Formatting"
        className="toolbar-scroll order-2 flex min-w-0 basis-full items-center gap-0.5 overflow-x-auto p-0.5 md:order-1 md:flex-1 md:basis-0"
      >
        <IconButton
          icon={Undo2}
          label="Undo"
          disabled={off || !state.canUndo}
          onClick={() => run().undo().run()}
        />
        <IconButton
          icon={Redo2}
          label="Redo"
          disabled={off || !state.canRedo}
          onClick={() => run().redo().run()}
        />
        <ToolbarDivider />
        <IconButton
          icon={Heading1}
          label="Heading 1"
          toggle
          active={state.h1}
          disabled={off}
          onClick={() => run().toggleHeading({ level: 1 }).run()}
        />
        <IconButton
          icon={Heading2}
          label="Heading 2"
          toggle
          active={state.h2}
          disabled={off}
          onClick={() => run().toggleHeading({ level: 2 }).run()}
        />
        <IconButton
          icon={Heading3}
          label="Heading 3"
          toggle
          active={state.h3}
          disabled={off}
          onClick={() => run().toggleHeading({ level: 3 }).run()}
        />
        <IconButton
          icon={Pilcrow}
          label="Paragraph"
          disabled={off}
          onClick={() => run().setParagraph().run()}
        />
        <IconButton
          icon={TextQuote}
          label="Quote"
          toggle
          active={state.blockquote}
          disabled={off}
          onClick={() => run().toggleBlockquote().run()}
        />
        <IconButton
          icon={SquareCode}
          label="Code block"
          toggle
          active={state.codeBlock}
          disabled={off}
          onClick={() => run().toggleCodeBlock().run()}
        />
        <IconButton
          icon={Minus}
          label="Horizontal rule"
          disabled={off}
          onClick={() => run().setHorizontalRule().run()}
        />
        <ToolbarDivider />
        <IconButton
          icon={Bold}
          label="Bold"
          toggle
          active={state.bold}
          disabled={off}
          onClick={() => run().toggleBold().run()}
        />
        <IconButton
          icon={Italic}
          label="Italic"
          toggle
          active={state.italic}
          disabled={off}
          onClick={() => run().toggleItalic().run()}
        />
        <IconButton
          icon={Strikethrough}
          label="Strikethrough"
          toggle
          active={state.strike}
          disabled={off}
          onClick={() => run().toggleStrike().run()}
        />
        <IconButton
          icon={Code}
          label="Inline code"
          toggle
          active={state.code}
          disabled={off}
          onClick={() => run().toggleCode().run()}
        />
        <IconButton
          icon={Link}
          label="Link"
          toggle
          active={state.link}
          disabled={off}
          onClick={() => void editLink(editor, prompt)}
        />
        <IconButton
          icon={ImagePlus}
          label="Image"
          toggle
          active={state.image}
          disabled={off}
          onClick={() => void editImage(editor, prompt)}
        />
        <ToolbarDivider />
        <IconButton
          icon={List}
          label="Bullet list"
          toggle
          active={state.bulletList}
          disabled={off}
          onClick={() => run().toggleBulletList().run()}
        />
        <IconButton
          icon={ListOrdered}
          label="Numbered list"
          toggle
          active={state.orderedList}
          disabled={off}
          onClick={() => run().toggleOrderedList().run()}
        />
        <IconButton
          icon={ListTodo}
          label="Task list"
          toggle
          active={state.taskList}
          disabled={off}
          onClick={() => run().toggleTaskList().run()}
        />
        <ToolbarDivider />
        <IconButton
          icon={Table}
          label="Insert table"
          disabled={off || state.table}
          onClick={() => run().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
        />
        {state.table && !off && (
          <>
            <IconButton
              icon={BetweenHorizontalEnd}
              label="Add row below"
              onClick={() => run().addRowAfter().run()}
            />
            <IconButton
              icon={BetweenVerticalEnd}
              label="Add column right"
              onClick={() => run().addColumnAfter().run()}
            />
            <IconButton
              icon={TableRowsSplit}
              label="Delete row"
              onClick={() => run().deleteRow().run()}
            />
            <IconButton
              icon={TableColumnsSplit}
              label="Delete column"
              onClick={() => run().deleteColumn().run()}
            />
            <IconButton
              icon={Grid2x2X}
              label="Delete table"
              onClick={() => run().deleteTable().run()}
            />
          </>
        )}
      </div>

      <div className="order-1 ml-auto flex shrink-0 items-center md:gap-0.5 md:order-2">
        <div
          role="group"
          aria-label="Layout"
          className="flex items-center gap-0.5 rounded-lg bg-zinc-200/60 p-0.5 dark:bg-zinc-800"
        >
          <IconButton
            icon={Columns2}
            label="Side by side"
            toggle
            active={layout === "split"}
            onClick={() => onLayoutChange("split")}
          />
          <IconButton
            icon={PencilLine}
            label="Editor only"
            toggle
            active={layout === "editor"}
            onClick={() => onLayoutChange("editor")}
          />
          <IconButton
            icon={CodeXml}
            label="Raw markdown"
            toggle
            active={layout === "source"}
            onClick={() => onLayoutChange("source")}
          />
          <IconButton
            icon={Eye}
            label="View only"
            toggle
            active={layout === "preview"}
            onClick={() => onLayoutChange("preview")}
          />
        </div>
        {/* Small screens: these live in the More menu. */}
        <span className="hidden md:contents">
          <IconButton
            icon={RemoveFormatting}
            label="Raw markdown in left pane (side by side)"
            toggle
            active={layout === "split" && splitRaw}
            disabled={layout !== "split"}
            onClick={onToggleSplitRaw}
          />
          <IconButton
            icon={scrollLock ? Lock : LockOpen}
            label="Scroll both panes together (side by side)"
            toggle
            active={layout === "split" && scrollLock}
            disabled={layout !== "split"}
            onClick={onToggleScrollLock}
          />
          <ToolbarDivider />
        </span>
        <ExportMenu onExport={onExport} />
        <span className="hidden md:contents">
          <IconButton icon={Trash2} label="Clear document" onClick={onClear} />
          <ToolbarDivider />
        </span>
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        <span className="md:hidden">
          <MoreMenu
            items={[
              {
                label: "Raw markdown in editor pane",
                icon: RemoveFormatting,
                checked: layout === "split" && splitRaw,
                disabled: layout !== "split",
                onSelect: onToggleSplitRaw,
              },
              {
                label: "Scroll panes together",
                icon: scrollLock ? Lock : LockOpen,
                checked: layout === "split" && scrollLock,
                disabled: layout !== "split",
                onSelect: onToggleScrollLock,
              },
              { label: "Clear document", icon: Trash2, danger: true, onSelect: onClear },
            ]}
          />
        </span>
      </div>
    </header>
  );
}
