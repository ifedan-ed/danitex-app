// More: each app its own list (features/prep/More, features/school/More);
// both end in the account, signing in a computer, and signing out.
import { PrepMore } from "@/features/prep/More";
import { SchoolMore } from "@/features/school/More";
import { VARIANT } from "@/lib/config";

export default function More() {
  return VARIANT === "prep" ? <PrepMore /> : <SchoolMore />;
}
