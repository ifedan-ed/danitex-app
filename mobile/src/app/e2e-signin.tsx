// Signing in for the screenshot and test builds only (EXPO_PUBLIC_E2E=1;
// the route is behind that guard in app/_layout.tsx and unreachable in any
// store build): /e2e-signin?token=<access token from `api issue-token`>
// &school=<slug> signs in with that token alone, as PedsHub's app's
// e2e-signin does, so screens can be photographed against a throwaway API
// without a Zitadel. It has no refresh token, so it lasts as long as the
// token does.
//
// Two locks, either of which is enough (docs/mobile-apps.md, "The test
// sign-in"): the route's guard in app/_layout.tsx, and this screen itself,
// which signs nobody in unless the build was made with EXPO_PUBLIC_E2E=1.
// The second is here because a link that reached this screen in a store
// build (danitexprep://e2e-signin?token=…) would sign the person in to an
// account of the sender's choosing. Expo puts EXPO_PUBLIC_ values into the
// bundle when it is built, so in a store build the condition is the
// constant false and nothing after it can run.
import { useEffect } from "react";
import { Redirect, router, useLocalSearchParams } from "expo-router";

import { Loading } from "@/components/ui";
import { BASE_DOMAIN, VARIANT } from "@/lib/config";
import { useSession } from "@/lib/session";

const E2E = process.env.EXPO_PUBLIC_E2E === "1";

export default function E2ESignIn() {
  const { token, school, name, colour } = useLocalSearchParams<{ token?: string; school?: string; name?: string; colour?: string }>();
  const { chooseSchool, setSignedIn } = useSession();
  useEffect(() => {
    (async () => {
      if (!E2E || !token) return;
      if (VARIANT === "school" && school) {
        await chooseSchool({ slug: school, name: name || school, address: `${school}.${BASE_DOMAIN}`, motto: "", primary_colour: colour || "" });
      }
      await setSignedIn({ access: token, refresh: "" });
      router.replace("/");
    })();
  }, [token, school, name, colour, chooseSchool, setSignedIn]);
  if (!E2E) return <Redirect href="/" />;
  return <Loading label="Signing in…" />;
}
