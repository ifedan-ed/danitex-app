// One lesson of Electricity from the ground up, by its address
// (/learn/labs/electricity/<lesson>, the website's /learn/electricity/<lesson>).
import { router, useLocalSearchParams } from "expo-router";

import { Screen } from "@/components/Screen";
import { Button, Empty } from "@/components/ui";
import { Lesson } from "@/features/labs/electricity/Lesson";
import { electricityRoute, lessonOf } from "@/features/labs/electricity/lessons";

export default function ElectricityLesson() {
  const { lesson: id } = useLocalSearchParams<{ lesson: string }>();
  const lesson = lessonOf(id);
  if (!lesson) {
    return (
      <Screen title="Electricity">
        <Empty icon="zap" title="No such lesson" text="There is no electricity lesson at this address."
          action={<Button label="All the lessons" onPress={() => router.replace(electricityRoute as never)} />} />
      </Screen>
    );
  }
  // The lesson scrolls itself, so that each new step can start at its top.
  return <Screen title="Electricity" scroll={false}><Lesson key={lesson.id} lesson={lesson} /></Screen>;
}
