// Dark mode in the shared components (sign-in parts, the phone field, the
// date and time pickers, Markdown and MathText, the maths field, the sheets,
// the stepper, the icons): rendered under a dark scheme they take the dark
// palette's tokens, pictures stay on white paper, and light keeps exactly
// the values it had before.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from "react-native";
import { fireEvent, render, renderHook, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ConfirmItsYou } from "@/components/ConfirmItsYou";
import { DatePicker } from "@/components/DatePicker";
import { Icon, onFill } from "@/components/Icon";
import { Markdown } from "@/components/Markdown";
import { MathText } from "@/components/MathText";
import { useMathTheme } from "@/components/mathfield/MathField";
import { mathPage } from "@/components/mathfield/page";
import { PhoneField } from "@/components/PhoneField";
import { ReportProblem } from "@/components/ReportProblem";
import { Sheet } from "@/components/Sheet";
import { Field, Message, Panel, useSignInSt } from "@/components/SignInParts";
import { Stepper } from "@/components/Stepper";
import { TimePicker } from "@/components/TimePicker";
import { REASONS } from "@/features/shared/report";
import { brandFrom, BrandProvider } from "@/lib/brand";
import { contrast, palettes, SchemeProvider, type Scheme } from "@/lib/theme";

// The native picker as a plain view keeping its props, so its scheme can be read.
jest.mock("@react-native-community/datetimepicker", () => {
  const { View: V } = jest.requireActual("react-native");
  return {
    __esModule: true,
    DateTimePickerAndroid: { open: jest.fn() },
    default: (p: object) => <V testID="native-picker" {...p} />,
  };
});

const dark = palettes.dark;
const light = palettes.light;
const style = (id: string) => {
  const s = screen.getByTestId(id).props.style;
  return Object.assign({}, ...[s].flat(Infinity).filter(Boolean));
};
// As app/_layout.tsx nests them: the brand inside the scheme.
/** The colour a piece of text is drawn in: its own, else the nearest
 * enclosing <Text>'s (a paragraph's pieces nest inside it). */
const inkOf = (el: { props: { style?: unknown }; parent?: unknown } | null): string | undefined => {
  for (let e = el; e; e = e.parent as typeof el) {
    const colour = (StyleSheet.flatten(e.props.style as StyleProp<TextStyle>) as TextStyle | undefined)?.color;
    if (colour) return String(colour);
  }
  return undefined;
};
const inScheme = (scheme: Scheme, node: ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
    <QueryClientProvider client={new QueryClient()}>
      <SchemeProvider scheme={scheme}><BrandProvider>{node}</BrandProvider></SchemeProvider>
    </QueryClientProvider>
  </SafeAreaProvider>
);
const hookIn = (scheme: Scheme) => ({ wrapper: ({ children }: { children: ReactNode }) => inScheme(scheme, children) });

describe("sign-in parts", () => {
  const form = (
    <Panel title="Sign in">
      <Field label="Email" value="" testID="email" />
      <Message kind="error" text="Wrong password" testID="err" />
    </Panel>
  );

  it("take the dark field ground, text and messages in dark", async () => {
    await render(inScheme("dark", form));
    expect(style("email")).toMatchObject({ backgroundColor: dark.input, color: dark.text, borderColor: dark.borderStrong });
    expect(screen.getByTestId("email").props.placeholderTextColor).toBe(dark.subtle);
    expect(style("err")).toMatchObject({ color: dark.dangerFg, backgroundColor: dark.dangerBg });
    expect(screen.getByText("Sign in")).toHaveStyle({ color: dark.text });
  });

  it("keep their own light values exactly", async () => {
    await render(inScheme("light", form));
    expect(style("email")).toMatchObject({ backgroundColor: "#fafcfb", color: light.text });
    const { result } = await renderHook(() => useSignInSt(), hookIn("light"));
    expect(result.current.page.backgroundColor).toBe("#f7fbf9");
    expect(result.current.panel).toMatchObject({ borderColor: "#e3ebe6", shadowColor: "#123e2e" });
  });

  it("the page is the dark page, the card's edge the dark border", async () => {
    const { result } = await renderHook(() => useSignInSt(), hookIn("dark"));
    expect(result.current.page.backgroundColor).toBe(dark.bg);
    expect(result.current.panel).toMatchObject({ backgroundColor: dark.card, borderColor: dark.border });
  });

  it("the phone field's country button and number box are dark fields", async () => {
    await render(inScheme("dark", <PhoneField country="NG" onCountry={() => {}} value="" onChange={() => {}} testID="phone" />));
    expect(style("phone")).toMatchObject({ backgroundColor: dark.input, color: dark.text });
    const country = screen.getByRole("button", { name: /Country:/ });
    expect(Object.assign({}, ...[country.props.style].flat())).toMatchObject({ backgroundColor: dark.input, borderColor: dark.borderStrong });
  });
});

describe("date and time pickers", () => {
  it("draw a dark field and open the phone's calendar in dark", async () => {
    await render(inScheme("dark", <DatePicker label="Due" value="2026-11-30" onChange={() => {}} testID="due" />));
    expect(style("due")).toMatchObject({ backgroundColor: dark.input, borderColor: dark.borderStrong });
    expect(screen.getByText("Due")).toHaveStyle({ color: dark.muted });
    await fireEvent.press(screen.getByTestId("due"));
    expect(screen.getByTestId("native-picker").props.themeVariant).toBe("dark");
    expect(screen.getByLabelText("Close")).toHaveStyle({ backgroundColor: dark.scrim });
  });

  it("keep light's field and dimming as they were", async () => {
    await render(inScheme("light", <TimePicker label="Starts" value="16:00" onChange={() => {}} testID="starts" />));
    expect(style("starts")).toMatchObject({ backgroundColor: "#fafcfb" });
    await fireEvent.press(screen.getByTestId("starts"));
    expect(screen.getByTestId("native-picker").props.themeVariant).toBe("light");
    expect(screen.getByLabelText("Close")).toHaveStyle({ backgroundColor: "rgba(10,22,16,0.35)" });
  });
});

describe("Markdown and MathText", () => {
  const md = "Some `code` here.\n\n| x | y |\n| - | - |\n| 1 | 2 |\n\n![A cell](data:image/png;base64,iVBORw0KGgo=)";

  it("draw text, code and tables in the dark palette; pictures stay on white paper", async () => {
    await render(inScheme("dark", <MathText text={md} testID="md" />));
    // The paragraph's <Text> carries the colour; its pieces nest inside it.
    expect(inkOf(screen.getByText(/Some/))).toBe(dark.text);
    expect(screen.getByText("code")).toHaveStyle({ backgroundColor: dark.well, color: dark.text });
    expect(screen.getByTestId("md-table")).toHaveStyle({ backgroundColor: dark.card, borderColor: dark.border });
    expect(screen.getByLabelText("A cell")).toHaveStyle({ backgroundColor: dark.paper });
    expect(dark.paper).toBe("#ffffff");
  });

  it("plain text follows the scheme as it changes", async () => {
    const r = await render(inScheme("light", <MathText text="Plain words" />));
    expect(screen.getByText("Plain words")).toHaveStyle({ color: light.text });
    await r.rerender(inScheme("dark", <MathText text="Plain words" />));
    expect(screen.getByText("Plain words")).toHaveStyle({ color: dark.text });
  });

  it("Markdown's links keep the brand's colour, readable on the dark card", async () => {
    await render(inScheme("dark", <Markdown text="[Open](https://danitex.org)" style={{ fontSize: 16, color: dark.text }} />));
    const link = screen.getByText("Open");
    const colour = Object.assign({}, ...[link.props.style].flat()).color as string;
    expect(contrast(colour, dark.card)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("the maths field's page", () => {
  it("is given the scheme's colours and color-scheme", async () => {
    const { result } = await renderHook(() => useMathTheme(), hookIn("dark"));
    expect(result.current).toMatchObject({ text: dark.text, muted: dark.muted, placeholder: dark.subtle, scheme: "dark" });
    expect(mathPage(result.current, { shortcuts: {} })).toContain(":root{color-scheme:dark}");
  });

  it("is as it was in light", async () => {
    const { result } = await renderHook(() => useMathTheme(), hookIn("light"));
    expect(result.current).toMatchObject({ text: "#16201b", muted: "#4f5c55", placeholder: "#626e67", primary: "#1f6b4f", selection: brandFrom(null, "light").soft, scheme: "light" });
  });
});

describe("sheets and controls", () => {
  it("a sheet is a dark card over the dark scrim; light keeps its dimming", async () => {
    const sheet = (s: Scheme) => inScheme(s, <Sheet open title="Topics" onClose={() => {}} testID="sheet"><Text>Algebra</Text></Sheet>);
    const r = await render(sheet("dark"));
    expect(style("sheet")).toMatchObject({ backgroundColor: dark.card });
    expect(screen.getAllByLabelText("Close Topics")[0]).toHaveStyle({ backgroundColor: dark.scrim });
    expect(screen.getByText("Topics")).toHaveStyle({ color: dark.text });
    await r.rerender(sheet("light"));
    expect(screen.getAllByLabelText("Close Topics")[0]).toHaveStyle({ backgroundColor: "rgba(14,26,20,0.45)" });
  });

  it("the stepper's box and number are dark", async () => {
    await render(inScheme("dark", <Stepper value={20} min={5} max={100} step={5} label="Questions" onChange={() => {}} testID="count" />));
    expect(style("count")).toMatchObject({ color: dark.text, borderColor: dark.border });
  });

  it("the report sheet is the dark page with dark reasons", async () => {
    await render(inScheme("dark", <ReportProblem open title="Report a problem" about="Your conversation" who="The school sees it."
      send={async () => ({ message: "Sent" })} onClose={() => {}} testID="report" />));
    expect(style("report")).toMatchObject({ backgroundColor: dark.bg });
    expect(screen.getByText("Your conversation")).toHaveStyle({ color: dark.muted });
    const [first] = REASONS[0];
    expect(style(`report-${first}`)).toMatchObject({ backgroundColor: dark.card, borderColor: dark.border });
  });

  it("confirming it's you is the dark page with dark text", async () => {
    await render(inScheme("dark", <ConfirmItsYou onDone={() => {}} />));
    expect(style("confirm-its-you")).toMatchObject({ backgroundColor: dark.bg });
    expect(screen.getByText("Confirm it’s you")).toHaveStyle({ color: dark.text });
  });
});

describe("icons", () => {
  it("are drawn in the scheme's text colour unless given one", async () => {
    await render(inScheme("dark", <View testID="i"><Icon name="left" /></View>));
    // SvgXml keeps the colour as its prop.
    const svg = screen.getByTestId("i").children[0] as unknown as { props: { color: string } };
    expect(svg.props.color).toBe(dark.text);
  });

  it("a filled tick's mark reads on its fill in both schemes", () => {
    // Light's fills keep the white tick they always had.
    expect(onFill(light.primary)).toBe("#ffffff");
    expect(onFill(light.ok)).toBe("#ffffff");
    // Dark's lightened fills take a dark tick.
    for (const fill of [dark.primary, dark.ok]) expect(contrast(onFill(fill), fill)).toBeGreaterThanOrEqual(4.5);
    expect(onFill("white")).toBe("#ffffff");
  });
});
