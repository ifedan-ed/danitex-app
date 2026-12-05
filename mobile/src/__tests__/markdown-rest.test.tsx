// The rest of the app's typed text as Markdown (2026-11-14): school messages
// and highlight notes drawn by the shared renderer, a notice's preview and a
// notification as plain words without the Markdown, and links on a bubble in
// the brand's colour drawn in the bubble's own text colour.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import { MathText } from "@/components/MathText";
import { ToastHost } from "@/components/ui";
import { MessageThread } from "@/features/school/Messages";
import { plainExcerpt } from "@/features/shared/plainMath";

jest.setTimeout(30000);
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true }, useNavigation: () => ({ dispatch: jest.fn() }) }));

const slow = { timeout: 8000 };
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

beforeEach(() => configure({ origin: "https://kings.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} }));

describe("a preview in plain words", () => {
  test("a notice's Markdown without its symbols", () => {
    expect(plainExcerpt("## Sports day\n\nBring **water** and a *hat*.\n\n- Friday\n- 9 am")).toBe("Sports day. Bring water and a hat. Friday; 9 am");
  });

  test("a table's cells joined, maths in Unicode, a link's words", () => {
    expect(plainExcerpt("| Class | Time |\n|---|---|\n| JSS1 | 9 am |")).toBe("Class · Time; JSS1 · 9 am");
    expect(plainExcerpt("Area is $x^2$, see [the form](https://kings.danitex.org/f).")).toBe("Area is x², see the form.");
  });
});

test("a link on a bubble in the brand's colour takes the bubble's text colour", async () => {
  await render(<MathText text="See [the form](https://kings.danitex.org/f)" style={{ color: "#ffffff" }} linkColour="#ffffff" />);
  expect(screen.getByText("the form")).toHaveStyle({ color: "#ffffff", textDecorationLine: "underline" });
});

test("a school message is drawn as Markdown", async () => {
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    if (String(url).endsWith("/api/v1/school/messages/students/11")) {
      return reply({ student_id: 11, student: "Okafor Ada", class: "JSS1 A", form_teacher: "Mr Ibrahim", from_school: true, messages: [
        { id: 1, sender: "Mrs Okafor", mine: false, body: "Please note:\n\n- **Ada** is unwell\n- back on Monday", sent_at: "2026-11-14T08:00:00Z" },
        { id: 2, sender: "Me", mine: true, body: "Thank you, see [the policy](https://kings.danitex.org/p).", sent_at: "2026-11-14T08:05:00Z" },
      ] });
    }
    throw new Error(`unexpected ${String(url)}`);
  }) as typeof fetch;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={qc}><ToastHost><MessageThread studentId={11} name="Pupil" /></ToastHost></QueryClientProvider>
    </SafeAreaProvider>,
  );
  // Message text is reading text: each paragraph one native text view
  // (jest.setup.js's stand-in), its bold word and link runs of it.
  const item = await screen.findByText("Ada is unwell", {}, slow);
  type Run = { text: string; weight: number; underline: boolean };
  expect((item.props.paragraph.runs as Run[]).find((r) => r.text === "Ada")).toMatchObject({ weight: 700 });
  expect(screen.getAllByText("•")).toHaveLength(2);
  expect(screen.queryByText(/\*\*/)).toBeNull();
  const policy = screen.getByText("Thank you, see the policy.");
  expect((policy.props.paragraph.runs as Run[]).find((r) => r.text === "the policy")).toMatchObject({ underline: true });
});
