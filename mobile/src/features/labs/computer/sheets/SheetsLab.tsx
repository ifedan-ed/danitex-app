// Spreadsheets on the phone (web/src/complabs/sheets/SheetsLab.tsx): the
// moves one at a time on a live worksheet, whole sheets with a checklist,
// and the mastery check: a sales sheet and a class result sheet, unaided.
// The tasks and what is checked are the website's (tasks.ts).
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Card } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { computerPracticalsRoute, type LabInfo } from "../catalogue";
import { LabFrame } from "../LabFrame";
import { TaskCheck, TaskSequence, type Bench } from "../TaskScreens";
import type { Book } from "./book";
import { SheetApp } from "./SheetApp";
import { guided, mastery, practice } from "./tasks";

type Tab = "learn" | "practise" | "check";
const tabs = [{ value: "learn", label: "Learn the moves" }, { value: "practise", label: "Practise" }, { value: "check", label: "Mastery check" }] as const;

const bench: Bench<Book> = (book, change, locked) => <SheetApp book={book} onChange={change} locked={locked} />;

export function SheetsLab({ lab }: { lab: LabInfo }) {
  const [tab, setTab] = useState<Tab>("learn");
  const st = useSt();
  const colors = useColors();
  return (
    <LabFrame lab={lab} tabs={tabs} tab={tab} onTab={setTab}>
      {tab === "learn" && <TaskSequence key="learn" lab="sheets" tasks={guided} showHow bench={bench} after="Those are the moves. Go on to Practise: whole sheets, with a checklist but no instructions." />}
      {tab === "practise" && (
        <>
          <TaskSequence key="practise" lab="sheets" tasks={practice} bench={bench} after="When these feel easy, take the mastery check." />
          <Card onPress={() => router.push(computerPracticalsRoute as never)} style={st.more} testID="sheets-more">
            <Icon name="flask" size={20} color={colors.primary} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={st.moreName}>More sheets, marked as in the examination</Text>
              <Text style={st.moreText}>The Computer Studies and Data Processing practicals have worksheet steps, with COUNTIF, SUMIF, RANK and VLOOKUP, and SQL steps for databases.</Text>
            </View>
            <Icon name="right" size={18} color={colors.subtle} />
          </Card>
        </>
      )}
      {tab === "check" && <TaskCheck lab={lab} tasks={mastery} bench={bench} />}
    </LabFrame>
  );
}

const useSt = makeStyles((colors) => ({
  more: { flexDirection: "row", alignItems: "center", gap: 10 },
  moreName: { color: colors.text, fontSize: 15.5, fontWeight: "700" },
  moreText: { color: colors.muted, fontSize: 14, lineHeight: 19 },
}));
