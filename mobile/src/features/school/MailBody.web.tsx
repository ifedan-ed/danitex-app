// The web build's message body (screenshots and tests): the same page as
// the phone's (mailPage), in a frame sandboxed with no scripts and no
// same-origin access; a link (target _blank, as the API writes them) opens
// in a new tab, outside the sandbox.
import { createElement } from "react";

import { currentOrigin } from "@/api/client";
import { useColors } from "@/lib/theme";
import { mailPage } from "./mail";

export function MailBody({ html, images }: { html: string; images: boolean }) {
  const origin = currentOrigin();
  const c = useColors();
  // A srcdoc frame has no address of its own, so the API's relative
  // picture addresses are made whole (the phone's view has a base URL).
  const whole = html.replace(/(src=")\/api\//g, `$1${origin}/api/`);
  return createElement("iframe", {
    "data-testid": "mail-body",
    title: "Message",
    srcDoc: mailPage(whole, { origin, images }),
    sandbox: "allow-popups allow-popups-to-escape-sandbox",
    referrerPolicy: "no-referrer",
    style: { flex: 1, border: 0, width: "100%", height: "100%", background: c.paper },
  });
}
