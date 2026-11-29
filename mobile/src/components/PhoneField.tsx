// A phone number as people dial it, with the country before it: Nigeria
// chosen at first (the owner: "country code auto nigeria select unless
// changed"), a tap on the flag to choose another, and a number typed with +
// and its code read as it is (docs/signin.md, Phone numbers). The website's
// PhoneInput does the same with every country; the app lists the countries
// danitex's schools and families are in, and the + form covers the rest.
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Modal } from "@/components/Modal";
import type { CountryCode } from "libphonenumber-js/min";
import { SafeAreaView } from "react-native-safe-area-context";

import { COUNTRIES } from "@/lib/signin";
import { makeStyles, palettes, useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { useSignInSt } from "./SignInParts";

export function PhoneField({ country, onCountry, value, onChange, onSubmit, testID }: {
  country: CountryCode; onCountry: (c: CountryCode) => void; value: string; onChange: (v: string) => void; onSubmit?: () => void; testID?: string;
}) {
  const colors = useColors();
  const page = useSignInSt();
  const st = useSt();
  const [open, setOpen] = useState(false);
  const c = COUNTRIES.find((x) => x.code === country) ?? COUNTRIES[0];
  return (
    <>
      <Text style={page.label}>Phone number</Text>
      <View style={st.row}>
        <Pressable onPress={() => setOpen(true)} style={st.country} accessibilityRole="button" accessibilityLabel={`Country: ${c.name} ${c.dial}. Change`}>
          <Text style={{ fontSize: 18 }}>{c.flag}</Text>
          <Text style={st.dial}>{c.dial}</Text>
          <Icon name="down" size={14} color={colors.muted} />
        </Pressable>
        <TextInput value={value} onChangeText={onChange} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber"
          placeholder="0803 000 0123" placeholderTextColor={colors.subtle} onSubmitEditing={onSubmit} returnKeyType="next"
          style={[page.input, st.number]} accessibilityLabel="Phone number" testID={testID} />
      </View>
      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.card }}>
          <View style={st.sheetHead}>
            <Text style={st.sheetTitle}>Country</Text>
            <Pressable onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8}><Icon name="x" /></Pressable>
          </View>
          <FlatList data={COUNTRIES} keyExtractor={(x) => x.code}
            ListFooterComponent={<Text style={st.foot}>Another country? Type the number with + and its country code.</Text>}
            renderItem={({ item }) => (
              <Pressable onPress={() => { onCountry(item.code); setOpen(false); }} style={st.item} accessibilityRole="button"
                accessibilityState={{ selected: item.code === country }}>
                <Text style={{ fontSize: 20 }}>{item.flag}</Text>
                <Text style={st.itemName}>{item.name}</Text>
                <Text style={st.itemDial}>{item.dial}</Text>
                {item.code === country ? <Icon name="check" size={18} color={colors.primary} /> : null}
              </Pressable>
            )} />
        </SafeAreaView>
      </Modal>
    </>
  );
}

const useSt = makeStyles((colors) => ({
  row: { flexDirection: "row", gap: 8, marginBottom: 12 },
  // minWidth 0: a text box has a width of its own (about twenty letters in
  // a browser), and without this the row will not shrink it, so beside the
  // country button it ran out past the card's edge on a phone-wide screen.
  number: { flex: 1, minWidth: 0, marginBottom: 0 },
  country: { flexDirection: "row", alignItems: "center", gap: 6, height: 52, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12,
    // The sign-in field's ground (SignInParts' input), so the two boxes match.
    backgroundColor: colors === palettes.light ? "#fafcfb" : colors.input },
  dial: { color: colors.text, fontSize: 16, fontWeight: "600" },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  sheetTitle: { fontSize: 18, fontWeight: "800", color: colors.text },
  item: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  itemName: { flex: 1, color: colors.text, fontSize: 16 },
  itemDial: { color: colors.muted, fontSize: 15 },
  foot: { color: colors.muted, fontSize: 14, padding: 16, lineHeight: 20 },
}));
