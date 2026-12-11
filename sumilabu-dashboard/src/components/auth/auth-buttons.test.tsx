// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw/http";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";

import { SignInButton } from "./sign-in-button";
import { SignOutButton } from "./sign-out-button";

const server = setupServer(
  http.get("/api/auth/providers", () => HttpResponse.json({ google: { type: "oauth" } })),
  http.get("/api/auth/csrf", () => HttpResponse.json({ csrfToken: "test-csrf" })),
);

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());

it("requests the Google account chooser and lets the visitor retry if opening it fails", async () => {
  const started = Promise.withResolvers<{ form: URLSearchParams; prompt: string | null }>();
  const release = Promise.withResolvers<void>();
  server.use(http.post("/api/auth/signin/google", async ({ request }) => {
    started.resolve({ form: new URLSearchParams(await request.text()), prompt: new URL(request.url).searchParams.get("prompt") });
    await release.promise;
    return HttpResponse.error();
  }));

  render(<SignInButton callbackUrl="/packages" />);
  await userEvent.setup().click(screen.getByRole("button", { name: "Sign in with Google" }));
  const { form, prompt } = await started.promise;
  expect(prompt).toBe("select_account");
  expect(form.get("callbackUrl")).toBe("/packages");
  expect(form.get("csrfToken")).toBe("test-csrf");
  expect((screen.getByRole("button", { name: "Opening Google…" }) as HTMLButtonElement).disabled).toBe(true);

  release.resolve();
  await waitFor(() => expect((screen.getByRole("button", { name: "Sign in with Google" }) as HTMLButtonElement).disabled).toBe(false));
});

it("posts sign-out with CSRF protection and re-enables the button if the request fails", async () => {
  const started = Promise.withResolvers<URLSearchParams>();
  const release = Promise.withResolvers<void>();
  server.use(http.post("/api/auth/signout", async ({ request }) => {
    started.resolve(new URLSearchParams(await request.text()));
    await release.promise;
    return HttpResponse.error();
  }));

  render(<SignOutButton className="" />);
  const button = screen.getByRole<HTMLButtonElement>("button", { name: "Sign out" });
  await userEvent.setup().click(button);
  const form = await started.promise;
  expect(form.get("callbackUrl")).toBe("/signin");
  expect(form.get("csrfToken")).toBe("test-csrf");
  expect(button.disabled).toBe(true);

  release.resolve();
  await waitFor(() => expect(button.disabled).toBe(false));
});
