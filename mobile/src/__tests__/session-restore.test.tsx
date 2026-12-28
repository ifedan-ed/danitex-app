// An unavailable secure store is different from a first launch. Until a
// complete read succeeds, keep both private screens and sign-in out of reach.
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Pressable, Text } from "react-native";
import * as SecureStore from "expo-secure-store";
import { SessionProvider, useSession } from "@/lib/session";
import { VARIANT } from "@/lib/config";

jest.mock("@/lib/push", () => ({ registerPushDevice: jest.fn(async () => {}), forgetPushDevice: jest.fn(async () => {}) }));

const get = jest.mocked(SecureStore.getItemAsync);

function Probe() {
  const { ready, signedIn, restoreProblem } = useSession();
  if (restoreProblem) {
    return restoreProblem.retry
      ? <Pressable onPress={restoreProblem.retry}><Text>Try again</Text></Pressable>
      : <Text>Reading again</Text>;
  }
  return <Text>{ready ? (signedIn ? "Account" : "Choose sign-in") : "Starting"}</Text>;
}

beforeEach(async () => {
  if (VARIANT === "school") await SecureStore.setItemAsync("school", JSON.stringify({ slug: "demo", address: "demo.danitex.org" }));
  jest.clearAllMocks();
});

afterEach(() => {
  jest.useRealTimers();
});

test("a failed startup read can be retried without wiping the account or opening a screen", async () => {
  await SecureStore.setItemAsync("refresh", "test-only");
  get.mockRejectedValueOnce(new Error("storage is busy"));
  const onSignOut = jest.fn();
  await render(<SessionProvider onSignOut={onSignOut}><Probe /></SessionProvider>);
  await screen.findByText("Try again");
  expect(screen.queryByText("Choose sign-in")).toBeNull();
  expect(screen.queryByText("Account")).toBeNull();
  expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
  expect(onSignOut).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText("Try again"));
  await screen.findByText("Account");
  expect(get).toHaveBeenCalledTimes(6);
  await SecureStore.deleteItemAsync("refresh");
});

test("a stalled read expires and cannot replace a completed retry", async () => {
  jest.useFakeTimers();
  let resolve!: (stored: string) => void;
  get.mockImplementationOnce(() => new Promise<string>((done) => { resolve = done; }));
  await render(<SessionProvider><Probe /></SessionProvider>);
  await act(async () => { await jest.advanceTimersByTimeAsync(12001); });
  expect(screen.getByText("Try again")).toBeTruthy();
  await fireEvent.press(screen.getByText("Try again"));
  await waitFor(() => expect(screen.getByText("Choose sign-in")).toBeTruthy());
  await act(async () => { resolve("obsolete"); });
  expect(screen.queryByText("Account")).toBeNull();
  expect(screen.getByText("Choose sign-in")).toBeTruthy();
});

test("a second failed read offers the same recovery without a retry loop", async () => {
  get.mockRejectedValueOnce(new Error("read failed"));
  await render(<SessionProvider><Probe /></SessionProvider>);
  await screen.findByText("Try again");
  get.mockRejectedValueOnce(new Error("still unavailable"));
  await fireEvent.press(screen.getByText("Try again"));
  await screen.findByText("Try again");
  expect(get).toHaveBeenCalledTimes(6);
  expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
});
