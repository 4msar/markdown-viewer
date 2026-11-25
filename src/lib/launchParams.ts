import { MAX_FILE_BYTES } from "./importFile.ts";

/** What the page was asked to open through its query string. */
export type LaunchRequest =
  | { kind: "url"; url: string }
  | { kind: "text"; text: string }
  | { kind: "error"; error: string };

const PARAMS = ["open", "text"] as const;

/**
 * Reads `?open=<url>` (a remote .md/.txt file) or `?text=<markdown>`.
 * `open` wins when both are present. Returns null when neither is set.
 */
export function readLaunchParams(search: string): LaunchRequest | null {
  const params = new URLSearchParams(search);
  const url = params.get("open")?.trim();
  if (url) return { kind: "url", url };

  const text = params.get("text");
  if (text === null || text.trim() === "") return null;
  if (text.length > MAX_FILE_BYTES) return { kind: "error", error: "The text is larger than 5 MB" };
  return { kind: "text", text: text.replace(/\r\n?/g, "\n") };
}

/** The same URL without the launch params, so a reload does not open the file again. */
export function withoutLaunchParams(href: string): string {
  const url = new URL(href);
  for (const name of PARAMS) url.searchParams.delete(name);
  return url.toString();
}
