// @vitest-environment jsdom

import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";

import { parseScorecard } from "@/lib/scorecard/contract";
import sample from "@/lib/scorecard/fixtures/sample.json";
import type { ScorecardData } from "@/lib/scorecard/server";
import { DEFAULT_VIEW, readStoredView, serializeView, VIEW_STORAGE_KEY } from "@/lib/scorecard/view-state";

import { ScorecardView } from "./scorecard-view";

const parsed = parseScorecard(sample);
if (!parsed.ok) throw new Error("The sample scorecard must parse");
const data: ScorecardData = { doc: parsed.doc, receivedAt: "2026-11-02T23:05:00Z", trend: [] };
const nowIso = "2026-11-03T02:00:00Z";
const server = setupServer();

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  cleanup();
  localStorage.clear();
  history.replaceState(null, "", "/");
  server.resetHandlers();
});
afterAll(() => server.close());

it("explains when no scorecard has arrived", () => {
  render(<ScorecardView data={null} nowIso={nowIso} />);
  expect(screen.getByRole("heading", { name: "No scorecard has been uploaded yet" })).toBeTruthy();
  expect(screen.queryByRole("searchbox")).toBeNull();
});

it("shows an empty result for a search and restores the rows when the search is cleared", async () => {
  render(<ScorecardView data={data} nowIso={nowIso} />);
  const user = userEvent.setup();
  const search = screen.getByRole("searchbox", { name: "Search" });
  expect(screen.getAllByTestId("scorecard-row")).toHaveLength(data.doc.items.length);

  await user.type(search, "unfindable package");
  expect(screen.queryAllByTestId("scorecard-row")).toHaveLength(0);
  expect(screen.getAllByText("Nothing matches these filters.").length).toBeGreaterThan(0);

  await user.clear(search);
  expect(screen.getAllByTestId("scorecard-row")).toHaveLength(data.doc.items.length);
});

it("takes an explicit view from the URL and resets remembered preferences on request", async () => {
  localStorage.setItem(VIEW_STORAGE_KEY, serializeView({ ...DEFAULT_VIEW, tab: "changes" }));
  history.replaceState(null, "", "/packages#tab=rankings");
  render(<ScorecardView data={data} nowIso={nowIso} />);
  expect(screen.getByRole("tab", { name: "Rankings", selected: true })).toBeTruthy();

  await userEvent.setup().click(screen.getByRole("button", { name: "Reset view" }));
  expect(screen.getByRole("tab", { name: "Scorecard", selected: true })).toBeTruthy();
  expect(window.location.hash).toBe("");
  expect(readStoredView(localStorage.getItem(VIEW_STORAGE_KEY)).tab).toBe("table");
});

it("keeps the current scorecard available if refreshing fails", async () => {
  const release = Promise.withResolvers<void>();
  server.use(http.post("/packages/refresh", async () => {
    await release.promise;
    return HttpResponse.json({ ok: false }, { status: 503 });
  }));
  render(<ScorecardView data={data} nowIso={nowIso} />);

  await userEvent.setup().click(screen.getByRole("button", { name: "Refresh data" }));
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Refreshing…" }).disabled).toBe(true);

  release.resolve();
  const retry = await screen.findByRole<HTMLButtonElement>("button", { name: "Refresh failed, try again" });
  expect(retry.disabled).toBe(false);
  expect(screen.getAllByTestId("scorecard-row")).toHaveLength(data.doc.items.length);
});

it("keeps a pending heart visible, then restores it and explains a rejected save", async () => {
  const started = Promise.withResolvers<unknown>();
  const release = Promise.withResolvers<void>();
  server.use(http.post("/packages/favourites", async ({ request }) => {
    started.resolve(await request.json());
    await release.promise;
    return HttpResponse.json({ ok: false }, { status: 403 });
  }));
  render(<ScorecardView data={data} nowIso={nowIso} />);
  const row = within(screen.getByRole("row", { name: /kazoku-ui/i }));
  const heart = row.getByRole("button", { name: "Add to favourites" });

  await userEvent.setup().click(heart);
  expect(await started.promise).toEqual({ id: "kazoku-ui", on: true });
  expect(heart.getAttribute("aria-pressed")).toBe("true");

  release.resolve();
  expect(await screen.findByText(/Could not save the heart on .*kazoku-ui/)).toBeTruthy();
  expect(heart.getAttribute("aria-pressed")).toBe("false");
});

it("saves rapid presses in order without undoing the newer press", async () => {
  const sent: unknown[] = [];
  const firstReply = Promise.withResolvers<void>();
  const secondReply = Promise.withResolvers<void>();
  server.use(http.post("/packages/favourites", async ({ request }) => {
    const body = await request.json();
    sent.push(body);
    if (sent.length === 1) {
      await firstReply.promise;
      return HttpResponse.json({ ok: true, favourites: ["kazoku-ui"] });
    }
    await secondReply.promise;
    return HttpResponse.json({ ok: true, favourites: ["chizu"] });
  }));
  render(<ScorecardView data={data} nowIso={nowIso} />);
  const user = userEvent.setup();
  const row = within(screen.getByRole("row", { name: /kazoku-ui/i }));
  const heart = row.getByRole("button", { name: "Add to favourites" });

  await user.click(heart);
  await waitFor(() => expect(sent).toEqual([{ id: "kazoku-ui", on: true }]));
  await user.click(heart);
  expect(sent).toEqual([{ id: "kazoku-ui", on: true }]);
  expect(heart.getAttribute("aria-pressed")).toBe("false");

  firstReply.resolve();
  await waitFor(() => expect(sent).toEqual([{ id: "kazoku-ui", on: true }, { id: "kazoku-ui", on: false }]));
  expect(heart.getAttribute("aria-pressed")).toBe("false");

  secondReply.resolve();
  const chizu = within(screen.getByRole("row", { name: /chizu/i }));
  expect(await chizu.findByRole("button", { name: "Remove from favourites" })).toBeTruthy();
});
