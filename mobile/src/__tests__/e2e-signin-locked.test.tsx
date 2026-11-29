// The test sign-in (app/e2e-signin.tsx) signs nobody in outside a build
// made for screenshots. These tests run without EXPO_PUBLIC_E2E, as a store
// build is made: a link that reached the screen with somebody's token
// (danitexprep://e2e-signin?token=…) must leave the phone as it was.
import { render } from "@testing-library/react-native";

import E2ESignIn from "@/app/e2e-signin";

const mockSetSignedIn = jest.fn();
const mockChooseSchool = jest.fn();
const mockRedirect = jest.fn();
jest.mock("@/lib/session", () => ({ useSession: () => ({ setSignedIn: mockSetSignedIn, chooseSchool: mockChooseSchool }) }));
jest.mock("expo-router", () => ({
  router: { replace: jest.fn() },
  Redirect: (p: { href: string }) => { mockRedirect(p.href); return null; },
  useLocalSearchParams: () => ({ token: "somebody-elses-token", school: "kings" }),
}));

test("signs nobody in, whatever token the link carries, and goes to the app's start", async () => {
  expect(process.env.EXPO_PUBLIC_E2E).toBeUndefined();
  await render(<E2ESignIn />);
  await new Promise((r) => setTimeout(r, 50));
  expect(mockSetSignedIn).not.toHaveBeenCalled();
  expect(mockChooseSchool).not.toHaveBeenCalled();
  expect(mockRedirect).toHaveBeenCalledWith("/");
});
