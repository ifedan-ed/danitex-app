// Night reading on the account screen, in both apps: when the warm tint
// shows and, once it can, how strong it is (lib/night.tsx). The website's
// account page has the same card (web/src/account/NightReading.tsx).
import { Text, View } from "react-native";

import { Card, Segmented, SectionTitle, useText } from "@/components/ui";
import { nightModeWords, nightStrengthWords, useNight, type NightMode, type NightStrength } from "@/lib/night";
import { gutter } from "@/lib/theme";

const modes: [NightMode, string][] = (["off", "on", "auto"] as const).map((m) => [m, nightModeWords[m]]);
const strengths: [NightStrength, string][] = (["gentle", "medium", "strong"] as const).map((s) => [s, nightStrengthWords[s]]);

export function NightReading() {
  const [night, setNight] = useNight();
  const text = useText();
  return (
    <>
      <SectionTitle title="Night reading" />
      <Card style={{ marginHorizontal: gutter, gap: 12 }} testID="night-reading">
        <Segmented value={night.mode} options={modes} onChange={(mode) => setNight({ ...night, mode })} />
        {night.mode !== "off" ? (
          <View style={{ gap: 8 }}>
            <Text style={text.label}>Strength</Text>
            <Segmented value={night.strength} options={strengths} onChange={(strength) => setNight({ ...night, strength })} />
          </View>
        ) : null}
      </Card>
    </>
  );
}
