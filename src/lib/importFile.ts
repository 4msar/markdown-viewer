const ALLOWED_EXTENSION = /\.(md|markdown|mdown|txt)$/i;

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const FILE_ACCEPT = ".md,.markdown,.mdown,.txt,text/markdown,text/plain";

export type ImportResult = { ok: true; name: string; text: string } | { ok: false; error: string };

export function stripExtension(fileName: string): string {
  const base = fileName.replace(/\.[^./\\]+$/, "");
  return base || fileName;
}

/** Returns an error message, or null when the file can be imported. */
export function validateFile(file: { name: string; size: number }): string | null {
  if (!ALLOWED_EXTENSION.test(file.name)) {
    return `"${file.name}" is not a .md or .txt file`;
  }
  if (file.size > MAX_FILE_BYTES) {
    return `"${file.name}" is larger than 5 MB`;
  }
  return null;
}

export async function importFile(file: File): Promise<ImportResult> {
  const error = validateFile(file);
  if (error) return { ok: false, error };
  try {
    const text = await file.text();
    return { ok: true, name: stripExtension(file.name), text: text.replace(/\r\n?/g, "\n") };
  } catch {
    return { ok: false, error: `Could not read "${file.name}"` };
  }
}

/**
 * Turns page links from common hosts into links to the raw file:
 * GitHub blob pages, GitHub gists and GitLab blob pages.
 */
export function toRawUrl(input: string): string {
  const url = new URL(input);
  if (url.hostname === "github.com") {
    const match = url.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/(.+)$/);
    if (match) return `https://raw.githubusercontent.com/${match[1]}/${match[2]}/${match[3]}`;
  }
  if (url.hostname === "gist.github.com" && !url.pathname.includes("/raw")) {
    return `https://gist.githubusercontent.com${url.pathname.replace(/\/$/, "")}/raw`;
  }
  if (url.hostname === "gitlab.com" && url.pathname.includes("/-/blob/")) {
    url.pathname = url.pathname.replace("/-/blob/", "/-/raw/");
    return url.toString();
  }
  return url.toString();
}

/** File name for a URL: the last path segment without its extension. */
export function nameFromUrl(input: string): string {
  const segment = new URL(input).pathname.split("/").filter(Boolean).pop() ?? "";
  const decoded = (() => {
    try {
      return decodeURIComponent(segment);
    } catch {
      return segment;
    }
  })();
  return decoded && decoded !== "raw" ? stripExtension(decoded) : "document";
}

export async function importFromUrl(
  input: string,
  fetcher: typeof fetch = fetch,
): Promise<ImportResult> {
  let url: string;
  try {
    const parsed = new URL(input.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { ok: false, error: "Only http and https links can be opened" };
    }
    url = toRawUrl(parsed.toString());
  } catch {
    return { ok: false, error: "That is not a valid link" };
  }

  let response: Response;
  try {
    response = await fetcher(url, { redirect: "follow" });
  } catch {
    return {
      ok: false,
      error: "Could not fetch the file. The server may not allow cross-site requests (CORS).",
    };
  }
  if (!response.ok) {
    return {
      ok: false,
      error: `The server answered ${response.status} ${response.statusText}`.trim(),
    };
  }

  const type = response.headers.get("content-type") ?? "";
  if (/text\/html|application\/xhtml/i.test(type)) {
    return {
      ok: false,
      error: "That link is a web page, not a markdown file. Use the raw file link.",
    };
  }
  const length = Number(response.headers.get("content-length") ?? 0);
  if (length > MAX_FILE_BYTES) return { ok: false, error: "The file is larger than 5 MB" };

  const text = await response.text();
  if (text.length > MAX_FILE_BYTES) return { ok: false, error: "The file is larger than 5 MB" };
  return { ok: true, name: nameFromUrl(url), text: text.replace(/\r\n?/g, "\n") };
}
