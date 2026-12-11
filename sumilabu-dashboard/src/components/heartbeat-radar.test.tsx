// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";

import { HeartbeatRadar } from "./heartbeat-radar";

afterEach(cleanup);

it("pins and unpins a heartbeat window with the keyboard", async () => {
  render(<HeartbeatRadar deviceId="clock" status="warning" timeline={[
    { label: "-15m", count: 0, hasPing: false, fromTime: "10:00", toTime: "10:15", events: [], memFreeMin: null, memFreeMax: null },
    { label: "now", count: 1, hasPing: true, fromTime: "10:15", toTime: "10:30", events: ["heartbeat"], memFreeMin: 4096, memFreeMax: 4096 },
  ]} />);
  const user = userEvent.setup();
  const missing = screen.getByRole("button", { name: "10:00 – 10:15, 0 pings", pressed: false });
  expect(screen.getByText("heartbeat ×1")).toBeTruthy();

  await user.tab();
  expect(document.activeElement).toBe(missing);
  await user.keyboard("{Enter}");
  expect(missing.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByText("No activity in this window")).toBeTruthy();

  await user.keyboard(" ");
  expect(missing.getAttribute("aria-pressed")).toBe("false");
  expect(screen.getByText("heartbeat ×1")).toBeTruthy();
});
