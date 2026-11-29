// Home: each app its own (features/prep/Home, features/school/Home).
import { PrepHome } from "@/features/prep/Home";
import { SchoolHome } from "@/features/school/Home";
import { VARIANT } from "@/lib/config";

export default function Home() {
  return VARIANT === "prep" ? <PrepHome /> : <SchoolHome />;
}
