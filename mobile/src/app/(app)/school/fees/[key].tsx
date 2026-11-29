// One invoice, by its pay key: /school/fees/<key>.
import { useLocalSearchParams } from "expo-router";

import { Invoice } from "@/features/school/Fees";

export default function InvoiceRoute() {
  const { key } = useLocalSearchParams<{ key: string }>();
  return <Invoice payKey={key} />;
}
