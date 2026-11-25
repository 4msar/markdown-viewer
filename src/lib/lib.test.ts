import { Editor } from "@tiptap/react";
import { describe, expect, it } from "vite-plus/test";
import { buildHtmlDocument, safeFileName } from "./exportFile.ts";
import { extensions } from "./extensions.ts";
import { readLaunchParams, withoutLaunchParams } from "./launchParams.ts";
import {
  MAX_FILE_BYTES,
  importFile,
  importFromUrl,
  nameFromUrl,
  stripExtension,
  toRawUrl,
  validateFile,
} from "./importFile.ts";
import { renderMarkdown } from "./renderMarkdown.ts";

describe("renderMarkdown", () => {
  it("renders GFM tables, task lists and strikethrough", () => {
    const html = renderMarkdown("| a | b |\n| - | - |\n| 1 | 2 |\n\n- [x] done\n\n~~gone~~");
    expect(html).toContain("<table>");
    expect(html).toContain('type="checkbox"');
    expect(html).toContain("<del>gone</del>");
  });

  it("strips scripts, event handlers and javascript: links", () => {
    const html = renderMarkdown(
      '<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">\n\n[x](javascript:alert(1))',
    );
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("javascript:");
  });

  it("opens links safely in a new tab", () => {
    const html = renderMarkdown("[site](https://example.com)");
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it("highlights known languages and escapes unknown ones", () => {
    expect(renderMarkdown("```js\nconst a = 1;\n```")).toContain("hljs-keyword");
    expect(renderMarkdown("```nope\n<b>\n```")).toContain("&lt;b&gt;");
  });
});

describe("importFile", () => {
  it("accepts markdown and text files", () => {
    expect(validateFile({ name: "notes.md", size: 10 })).toBeNull();
    expect(validateFile({ name: "NOTES.TXT", size: 10 })).toBeNull();
    expect(validateFile({ name: "a.markdown", size: 10 })).toBeNull();
  });

  it("rejects other types and oversized files", () => {
    expect(validateFile({ name: "photo.png", size: 10 })).toMatch(/not a \.md or \.txt/);
    expect(validateFile({ name: "big.md", size: MAX_FILE_BYTES + 1 })).toMatch(/larger/);
  });

  it("reads text, normalizes line endings and drops the extension", async () => {
    const result = await importFile(new File(["# Hi\r\nthere"], "my.notes.md"));
    expect(result).toEqual({ ok: true, name: "my.notes", text: "# Hi\nthere" });
  });

  it("strips only the last extension", () => {
    expect(stripExtension("readme.md")).toBe("readme");
    expect(stripExtension(".md")).toBe(".md");
  });
});

describe("exportFile", () => {
  it("builds a standalone document with an escaped title", () => {
    const doc = buildHtmlDocument("<a&b>", "<p>body</p>");
    expect(doc).toContain("<title>&lt;a&amp;b&gt;</title>");
    expect(doc).toContain("<p>body</p>");
    expect(doc.startsWith("<!doctype html>")).toBe(true);
  });

  it("sanitizes file names", () => {
    expect(safeFileName("a/b:c")).toBe("a-b-c");
    expect(safeFileName("  ")).toBe("document");
  });
});

describe("editor markdown round-trip", () => {
  const roundTrip = (markdown: string) => {
    const editor = new Editor({ extensions, content: markdown, contentType: "markdown" });
    const output = editor.getMarkdown();
    editor.destroy();
    return output;
  };

  it("keeps headings, marks and links", () => {
    const output = roundTrip(
      "# Title\n\nSome **bold**, *italic*, ~~strike~~ and `code` [link](https://example.com).",
    );
    expect(output).toContain("# Title");
    expect(output).toContain("**bold**");
    expect(output).toContain("*italic*");
    expect(output).toContain("~~strike~~");
    expect(output).toContain("`code`");
    expect(output).toContain("[link](https://example.com)");
  });

  it("keeps lists and task lists", () => {
    const output = roundTrip("- one\n- two\n\n1. first\n2. second\n\n- [x] done\n- [ ] todo");
    expect(output).toContain("- one");
    expect(output).toContain("1. first");
    expect(output).toContain("- [x] done");
    expect(output).toContain("- [ ] todo");
  });

  it("keeps tables, code blocks and quotes", () => {
    const output = roundTrip(
      "| a | b |\n| --- | --- |\n| 1 | 2 |\n\n```ts\nconst a = 1;\n```\n\n> quote",
    );
    expect(output).toMatch(/\|\s*a\s*\|\s*b\s*\|/);
    expect(output).toMatch(/\|\s*1\s*\|\s*2\s*\|/);
    expect(output).toContain("```ts\nconst a = 1;\n```");
    expect(output).toContain("> quote");
  });

  it("keeps images with alt text, inline and on their own line", () => {
    const output = roundTrip(
      "![Logo](https://example.com/logo.png)\n\nText with ![icon](https://example.com/i.svg) inside.",
    );
    expect(output).toContain("![Logo](https://example.com/logo.png)");
    expect(output).toContain("Text with ![icon](https://example.com/i.svg) inside.");
  });
});

describe("importFromUrl", () => {
  const reply = (body: string, init: ResponseInit = {}) =>
    (async () => new Response(body, init)) as unknown as typeof fetch;

  it("rewrites GitHub, Gist and GitLab page links to raw links", () => {
    expect(toRawUrl("https://github.com/a/b/blob/main/docs/README.md")).toBe(
      "https://raw.githubusercontent.com/a/b/main/docs/README.md",
    );
    expect(toRawUrl("https://gist.github.com/a/123")).toBe(
      "https://gist.githubusercontent.com/a/123/raw",
    );
    expect(toRawUrl("https://gitlab.com/a/b/-/blob/main/x.md")).toBe(
      "https://gitlab.com/a/b/-/raw/main/x.md",
    );
    expect(toRawUrl("https://example.com/x.md")).toBe("https://example.com/x.md");
  });

  it("names the document after the file in the URL", () => {
    expect(nameFromUrl("https://example.com/docs/My%20Notes.md")).toBe("My Notes");
    expect(nameFromUrl("https://gist.githubusercontent.com/a/123/raw")).toBe("document");
  });

  it("loads text and normalises line endings", async () => {
    const result = await importFromUrl("https://example.com/a.md", reply("# Hi\r\nthere"));
    expect(result).toEqual({ ok: true, name: "a", text: "# Hi\nthere" });
  });

  it("rejects bad links, HTML pages and HTTP errors", async () => {
    expect((await importFromUrl("not a url")).ok).toBe(false);
    expect((await importFromUrl("ftp://x/a.md")).ok).toBe(false);
    const html = await importFromUrl(
      "https://example.com/a",
      reply("<html>", { headers: { "content-type": "text/html" } }),
    );
    expect(html.ok).toBe(false);
    const missing = await importFromUrl("https://example.com/a.md", reply("", { status: 404 }));
    expect(missing.ok).toBe(false);
  });
});

describe("launch params", () => {
  it("reads ?open and ?text, preferring open", () => {
    expect(readLaunchParams("?open=https%3A%2F%2Fexample.com%2Fa.md")).toEqual({
      kind: "url",
      url: "https://example.com/a.md",
    });
    expect(readLaunchParams("?text=%23%20Hi%0D%0Athere")).toEqual({
      kind: "text",
      text: "# Hi\nthere",
    });
    expect(readLaunchParams("?text=x&open=https://example.com/a.md")?.kind).toBe("url");
  });

  it("ignores missing or empty params", () => {
    expect(readLaunchParams("")).toBeNull();
    expect(readLaunchParams("?open=&text=%20")).toBeNull();
  });

  it("strips only the launch params from the URL", () => {
    expect(withoutLaunchParams("https://md.test/?open=x&text=y&theme=dark#top")).toBe(
      "https://md.test/?theme=dark#top",
    );
    expect(withoutLaunchParams("https://md.test/?text=y")).toBe("https://md.test/");
  });
});
