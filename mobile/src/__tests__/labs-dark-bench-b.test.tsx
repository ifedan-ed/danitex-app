// The benches in dark mode: the words and controls around a bench follow the
// phone's scheme, while the drawing keeps its own light colours on a paper
// ground (bench/kit.tsx). Light stays exactly as it was.
import type { ReactElement } from "react";
import { render, screen } from "@testing-library/react-native";

import type { Practical as PublicPractical } from "@/api/prep";
import { momentsTask, springTask, titrationTask } from "@/features/labs/bench/fixtures";
import { MomentsBench } from "@/features/labs/bench/MomentsBench";
import { SpringBench } from "@/features/labs/bench/SpringBench";
import { TitrationBench } from "@/features/labs/bench/TitrationBench";
import { palettes, SchemeProvider, type Scheme } from "@/lib/theme";

const blank = (p: PublicPractical) => (p.table?.rows ?? []).map((r) => (r ?? []).map(() => ""));
const inScheme = (scheme: Scheme, el: ReactElement) => render(<SchemeProvider scheme={scheme}>{el}</SchemeProvider>);

describe.each(["light", "dark"] as const)("benches in %s", (scheme) => {
  const c = palettes[scheme];

  it("the titration bench's words, its reading field and its drawing's ground", async () => {
    const p = titrationTask();
    await inScheme(scheme, <TitrationBench practical={p} lab={p.lab!.titration!} table={blank(p)} onRecord={() => undefined} />);
    expect(screen.getByTestId("flask-seen")).toHaveStyle({ color: c.text });
    expect(screen.getByTestId("titration-reading")).toHaveStyle({ color: c.text, borderColor: c.borderStrong });
    // The field keeps its near-white ground in light; dark uses the scheme's.
    expect(screen.getByTestId("titration-reading")).toHaveStyle({ backgroundColor: scheme === "light" ? "#fafcfb" : c.input });
  });

  it("the spring bench's stopwatch and switch follow the scheme", async () => {
    const p = springTask();
    await inScheme(scheme, <SpringBench practical={p} lab={p.lab!.spring_oscillation!} table={blank(p)} onRecord={() => undefined} now={() => 0} />);
    expect(screen.getByText("Count for me")).toHaveStyle({ color: c.text });
    expect(screen.getByRole("timer")).toHaveStyle({ color: c.text });
  });

  it("the moments bench's words follow the scheme, its drawing sits on paper", async () => {
    const p = momentsTask();
    await inScheme(scheme, <MomentsBench practical={p} lab={p.lab!.moments!} table={blank(p)} onRecord={() => undefined} />);
    expect(screen.getByText(/The rule (is balanced|tips down)/)).toHaveStyle({ color: c.text });
    // In dark the drawing has its own paper ground; in light it stays clear.
    const drawing = screen.getAllByRole("image")[0];
    if (scheme === "dark") expect(drawing).toHaveStyle({ backgroundColor: c.paper });
    else expect(drawing).not.toHaveStyle({ backgroundColor: c.paper });
  });
});
