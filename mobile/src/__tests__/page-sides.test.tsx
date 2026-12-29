// The closed iPhone Duo's clock covers a strip down the right side. A page
// sized from the window, and a panel in a window of its own, keep clear.
import { Text, View } from "react-native";
import { render, screen } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

import { useRoomWidth, useSidePadding } from "@/lib/page";

const Probe = () => {
  const sides = useSidePadding(16);
  return <View><Text testID="room">{useRoomWidth()}</Text><Text testID="sides">{`${sides.paddingLeft} ${sides.paddingRight}`}</Text></View>;
};
const shown = () => [Number(screen.getByTestId("room").props.children), screen.getByTestId("sides").props.children];

it("takes the strip off the room, and pads a panel on that side only", async () => {
  await render(<Probe />);
  const [whole, plain] = shown();
  expect(plain).toBe("16 16");
  await screen.unmount();
  await render(<SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 34, left: 0, right: 84 }}><Probe /></SafeAreaInsetsContext.Provider>);
  expect(shown()).toEqual([(whole as number) - 84, "16 100"]);
});
