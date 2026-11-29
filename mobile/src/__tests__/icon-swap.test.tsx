// An icon swapped for another in the same place (tickFill to tick, flagFill
// to flag) is drawn afresh, not changed in place: react-native-svg, when it
// updates a drawing, resets an attribute that is taken away to SVG's
// default black, so a radio left unticked showed a solid black dot on the
// phones (School's "Viewing as", walkthrough 2026-11-28). The drawing is
// counted here by how many times it is made.
import { render } from "@testing-library/react-native";

import { Icon } from "@/components/Icon";

let mockMade = 0;
jest.mock("react-native-svg", () => ({
  SvgXml: () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("react").useEffect(() => { mockMade += 1; }, []);
    return null;
  },
}));

beforeEach(() => { mockMade = 0; });

test("another icon in the same place is a new drawing", async () => {
  const r = await render(<Icon name="tickFill" />);
  expect(mockMade).toBe(1);
  await r.rerender(<Icon name="tick" />);
  expect(mockMade).toBe(2);
  await r.rerender(<Icon name="flagFill" />);
  await r.rerender(<Icon name="flag" />);
  expect(mockMade).toBe(4);
});

test("the same icon in another colour or size is kept, not redrawn", async () => {
  const r = await render(<Icon name="tick" color="#123456" />);
  await r.rerender(<Icon name="tick" color="#654321" size={30} />);
  expect(mockMade).toBe(1);
});
