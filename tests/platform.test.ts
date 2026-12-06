import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_PLATFORM_SETTINGS, normalizePlatformSettings } from "../src/lib/platform";

test("platform settings fall back to safe defaults", () => {
  assert.deepEqual(normalizePlatformSettings(null), DEFAULT_PLATFORM_SETTINGS);
  assert.deepEqual(normalizePlatformSettings({ maxBotsPerUser: Number.NaN }), DEFAULT_PLATFORM_SETTINGS);
});

test("platform settings clamp member and payout limits", () => {
  const high = normalizePlatformSettings({
    maxBotsPerUser: 99,
    startingBalance: 1_000_000,
    minPayout: 9,
  });
  assert.equal(high.maxBotsPerUser, 5);
  assert.equal(high.startingBalance, 100_000);
  assert.equal(high.minPayout, 5);

  const low = normalizePlatformSettings({ maxBotsPerUser: 0, startingBalance: 1, minPayout: 1 });
  assert.equal(low.maxBotsPerUser, 1);
  assert.equal(low.startingBalance, 100);
  assert.equal(low.minPayout, 1.9);
});

test("platform settings trim the maintenance message and keep explicit booleans", () => {
  const settings = normalizePlatformSettings({
    maintenanceMode: true,
    maintenanceMessage: "  Back at 09:00 UTC.  ",
    signupEnabled: false,
    demoEnabled: false,
    shareEnabled: false,
  });
  assert.equal(settings.maintenanceMode, true);
  assert.equal(settings.maintenanceMessage, "Back at 09:00 UTC.");
  assert.equal(settings.signupEnabled, false);
  assert.equal(settings.demoEnabled, false);
  assert.equal(settings.shareEnabled, false);
});

test("blank maintenance copy falls back to the default message", () => {
  assert.equal(normalizePlatformSettings({ maintenanceMessage: "   " }).maintenanceMessage, DEFAULT_PLATFORM_SETTINGS.maintenanceMessage);
});
