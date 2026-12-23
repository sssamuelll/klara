import { expect, it, vi } from "vitest";

// Android's App plugin, reduced to its events (AppPlugin.java, BridgeActivity.java).
const app = vi.hoisted(() => ({ listeners: [] as [string, (data?: unknown) => void][] }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock("@capacitor/app", () => ({
  App: {
    addListener: async (event: string, fn: (data?: unknown) => void) => {
      app.listeners.push([event, fn]);
      return { remove: () => undefined };
    },
  },
}));
const emit = (event: string, data?: unknown) => {
  for (const [name, fn] of app.listeners) if (name === event) fn(data);
};

const { onAppPause } = await import("./native");

it("the permission dialog does not count as leaving the app, going to the background does", () => {
  const paused = vi.fn();
  onAppPause(paused);
  // Accepting the microphone dialog: the activity pauses and resumes, it never stops.
  emit("pause");
  emit("resume");
  emit("appStateChange", { isActive: true });
  expect(paused).not.toHaveBeenCalled();
  // Home button: the activity stops.
  emit("pause");
  emit("appStateChange", { isActive: false });
  expect(paused).toHaveBeenCalledTimes(1);
});
