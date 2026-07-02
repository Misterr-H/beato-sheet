// Server-only client for the Google Apps Script Web App.
// The URL + token live here (server-side) and MUST NOT be imported by client code.
//
// Apps Script 302-redirects the initial request to script.googleusercontent.com,
// so every request uses redirect:"follow". POSTs are sent as text/plain to avoid a
// CORS preflight (this code runs on the server, but the Apps Script also expects it).

const GAS_URL = process.env.GAS_WEB_APP_URL;
const TOKEN = process.env.GAS_API_TOKEN || "";

export const DEFAULT_SHEET = process.env.GAS_DEFAULT_SHEET || "";

function requireUrl(): string {
  if (!GAS_URL) {
    throw new Error("GAS_WEB_APP_URL is not set — add it to .env.local");
  }
  return GAS_URL;
}

export function errMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** GET the Apps Script Web App with the given query params (token is appended). */
export async function gasGet(params: Record<string, string>): Promise<unknown> {
  const url = requireUrl();
  const qs = new URLSearchParams({ ...params, token: TOKEN });
  const res = await fetch(`${url}?${qs.toString()}`, {
    redirect: "follow",
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Apps Script GET failed (HTTP ${res.status})`);
  return res.json();
}

/** POST to the Apps Script Web App as text/plain (avoids a CORS preflight). */
export async function gasPost(body: Record<string, unknown>): Promise<unknown> {
  const url = requireUrl();
  const res = await fetch(url, {
    method: "POST",
    redirect: "follow",
    cache: "no-store",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ ...body, token: TOKEN }),
  });
  if (!res.ok) throw new Error(`Apps Script POST failed (HTTP ${res.status})`);
  return res.json();
}
