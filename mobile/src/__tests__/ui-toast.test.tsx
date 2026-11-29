// The toast host: a toast asked for after the host has gone (a request
// answered after signing out, or after a test has ended) leaves no timer
// behind; one left behind fired after its test run was torn down and failed
// a later suite (learn-listen) in the same worker.
import { useEffect } from "react";
import { render, screen } from "@testing-library/react-native";

import { ToastHost, useToast } from "@/components/ui";

let late: ((m: string) => void) | null = null;
function Keeps() {
  const toast = useToast();
  useEffect(() => { late = toast; }, [toast]);
  return null;
}

test("a toast shows while the host is there, and one asked for after it has gone sets no timer", async () => {
  const view = await render(<ToastHost><Keeps /></ToastHost>);
  late!("Saved");
  expect(await screen.findByText("Saved")).toBeTruthy();
  await view.unmount();
  const spy = jest.spyOn(globalThis, "setTimeout");
  late!("Too late");
  expect(spy).not.toHaveBeenCalled();
  spy.mockRestore();
});
