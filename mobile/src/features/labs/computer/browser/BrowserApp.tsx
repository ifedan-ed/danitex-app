// The browser on a phone (web/src/complabs/browser/BrowserApp.tsx): tabs,
// the address bar with its padlock, Back, Forward, Reload, Home, the star
// and the bookmarks bar, a menu with History, Downloads, Bookmarks and
// Clear browsing data, and the page, on the website's browser (browser.ts)
// over the lab's made-up web (web.ts). Nothing is fetched.
//
// What a finger changes: the tabs scroll sideways; the menu is a sheet; a
// link's address, which a mouse shows by pointing, is shown by pressing and
// holding the link, as a phone's browser does. Keyboard shortcuts are left
// out, since a phone has none.
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { Icon, type IconName } from "@/components/Icon";
import { Button, Chip, tap } from "@/components/ui";
import { makeStyles, SchemeProvider, useColors } from "@/lib/theme";
import { LabDialog } from "../Dialog";
import {
  addressIn, back, backToSafety, canBack, canForward, claim, clearData, closePopup, closeTab, current, discard, download, follow, forward, go, home, INTERNAL, isBookmarked,
  keep, newTab, popupOf, proceed, reload, removeBookmark, securityOf, sentTo, submit, switchTab, titleOf, toggleBookmark, viewOf,
  type Browser, type Clear, type Done, type Filled, type Security, type View as Shown,
} from "./browser";
import { linkTo, parseUrl, searchAddress, type Block, type Look } from "./web";

// The sites' banner colours: the website's --bl-* (light theme; the app is light only).
const looks: Record<Look, string> = { green: "#1f7a4a", blue: "#2b62b5", red: "#c0392b", purple: "#6a3fa0", gold: "#b07a12", grey: "#5b6870", teal: "#13798a" };
const LINK = "#1a56b8";
const URL_GREEN = "#1d6b3a";

const securityText: Record<Security, string> = {
  secure: "Connection is secure", insecure: "Not secure", dangerous: "Not secure: certificate not valid", browser: "A page of the browser itself", none: "No site",
};

type Act = (next: Done, says?: string, tone?: "danger" | "success") => void;

type AppProps = { b: Browser; onChange: (b: Browser) => void; locked?: boolean };

/** The browser's window. It looks as a real browser does, light, in both
 * schemes: everything in it (its bars, the pages, its buttons and dialog
 * boxes) takes the light palette, and the lab around it follows the phone.
 * So the colours written out below (the tab strip, the sites' own colours,
 * the certificate warning, the scam pop-up) are the program's and the
 * pages', never the app's, and stay as they are. */
export function BrowserApp(props: AppProps) {
  return <SchemeProvider scheme="light"><BrowserWindow {...props} /></SchemeProvider>;
}

function BrowserWindow({ b, onChange, locked }: AppProps) {
  const st = useSt();
  const colors = useColors();
  const [typed, setTyped] = useState<string | null>(null);
  const [said, setSaid] = useState<{ text: string; tone?: "danger" | "success" } | null>(null);
  const [sheet, setSheet] = useState<null | "menu" | "clear">(null);
  const [info, setInfo] = useState(false);
  const tab = b.tabs.find((t) => t.id === b.active)!;
  const view = current(b);
  const address = addressIn(tab);
  const security = securityOf(view);
  const popup = popupOf(b);

  // A new page in front ends any typing in the address bar and closes the site
  // information (reset while rendering, React's way to follow a changed prop).
  const [shown, setShown] = useState(`${b.active} ${address}`);
  if (shown !== `${b.active} ${address}`) { setShown(`${b.active} ${address}`); setTyped(null); setInfo(false); }

  const act: Act = (next, says, tone) => {
    if (locked) return;
    setSheet(null);
    if (typeof next === "string") { setSaid({ text: next, tone: "danger" }); return; }
    // A threat fallen for while practising is explained at once; in the check nothing is.
    const fell = next.fallen.find((id) => !b.fallen.includes(id));
    const threat = fell ? threatIn(next, fell) : undefined;
    if (threat && next.coach) setSaid({ text: `Unsafe. ${threat.why}`, tone: "danger" });
    else setSaid(says ? { text: says, tone } : null);
    onChange(next);
  };
  const star = () => {
    const was = view.kind === "page" || view.kind === "search" ? isBookmarked(b, view.address) : false;
    act(toggleBookmark(b), was ? "Bookmark removed." : `Bookmarked: ${titleOf(view)}. It is on the bookmarks bar.`);
  };
  const starred = view.kind !== "internal" && isBookmarked(b, view.address);

  return (
    <View style={st.app} accessibilityLabel="Web browser">
      <View style={st.tabsRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.tabs} accessibilityLabel="Tabs" style={{ flex: 1 }}>
          {b.tabs.map((t, i) => {
            const title = titleOf(viewOf(b, addressIn(t)));
            const on = t.id === b.active;
            return (
              <View key={t.id} style={[st.tab, on && st.tabOn]}>
                <Pressable onPress={() => { tap(); act(switchTab(b, t.id)); }} style={st.tabMain} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Tab: ${title}`} testID={`tab-${i + 1}`}>
                  <Text style={[st.tabText, on && { color: colors.text }]} numberOfLines={1}>{title}</Text>
                </Pressable>
                <Pressable onPress={() => { tap(); act(closeTab(b, t.id)); }} hitSlop={6} style={st.tabX} accessibilityRole="button" accessibilityLabel={`Close tab: ${title}`} testID={`tab-close-${i + 1}`}>
                  <Icon name="x" size={14} color={colors.muted} />
                </Pressable>
              </View>
            );
          })}
        </ScrollView>
        <Tool icon="plus" label="New tab" disabled={locked} onPress={() => act(newTab(b))} testID="browser-newtab" />
      </View>

      <View style={st.bar}>
        <Tool icon="left" label="Back" disabled={locked || !canBack(b)} onPress={() => act(back(b))} testID="browser-back" />
        <Tool icon="right" label="Forward" disabled={locked || !canForward(b)} onPress={() => act(forward(b))} testID="browser-forward" />
        <Tool icon="refresh" label="Reload" disabled={locked} onPress={() => act(reload(b), "Reloaded.")} testID="browser-reload" />
        <Tool icon="home" label="Home" disabled={locked} onPress={() => act(home(b))} testID="browser-home" />
        <View style={{ flex: 1 }} />
        <Tool icon="more" label="Menu" disabled={locked} onPress={() => setSheet("menu")} testID="browser-menu" />
      </View>
      <View style={st.omni}>
        <Pressable onPress={() => { tap(); setInfo(!info); }} style={[st.lock, security === "dangerous" && { backgroundColor: colors.danger }]} accessibilityRole="button"
          accessibilityLabel={`Site information: ${securityText[security]}`} testID="browser-lock">
          <Icon name={security === "secure" ? "lock" : security === "none" ? "search" : security === "browser" ? "info" : "unlock"} size={16}
            color={security === "secure" ? colors.ok : security === "dangerous" ? "#fff" : security === "insecure" ? colors.danger : colors.muted} />
          {security === "insecure" || security === "dangerous" ? <Text style={[st.lockText, security === "dangerous" && { color: "#fff" }]}>Not secure</Text> : null}
        </Pressable>
        <TextInput style={st.omniInput} value={typed ?? address} editable={!locked} onChangeText={setTyped} onSubmitEditing={() => act(go(b, typed ?? address))}
          selectTextOnFocus autoCapitalize="none" autoCorrect={false} spellCheck={false} keyboardType="url" returnKeyType="go" accessibilityLabel="Address and search bar" testID="browser-address" />
        <Pressable onPress={() => { tap(); star(); }} disabled={locked} style={st.star} accessibilityRole="button" accessibilityLabel="Bookmark this page" accessibilityState={{ selected: starred }} testID="browser-star">
          <Icon name={starred ? "starFill" : "star"} size={20} color={starred ? colors.goldInk : colors.muted} />
        </Pressable>
      </View>
      {info ? <SiteInfo view={view} security={security} /> : null}

      {b.bookmarks.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.marks} accessibilityLabel="Bookmarks bar">
          {b.bookmarks.map((m, i) => (
            <View key={m.url} style={st.mark}>
              <Pressable onPress={() => { tap(); act(go(b, m.url)); }} onLongPress={() => setSaid({ text: m.url })} accessibilityRole="button" accessibilityLabel={m.title} testID={`bookmark-${i + 1}`} style={st.markMain}>
                <Icon name="starFill" size={13} color={colors.goldInk} /><Text style={st.markText} numberOfLines={1}>{m.title}</Text>
              </Pressable>
              <Pressable onPress={() => { tap(); act(removeBookmark(b, m.url), "Bookmark removed."); }} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Remove bookmark: ${m.title}`} testID={`bookmark-remove-${i + 1}`}>
                <Icon name="x" size={13} color={colors.subtle} />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      ) : null}

      <View style={st.view} accessibilityLabel={`Page: ${titleOf(view)}`}>
        <PageView b={b} view={view} act={act} show={(to) => setSaid({ text: to })} />
        {popup ? (
          <View style={st.popup} accessibilityRole="alert" accessibilityLabel={popup.title}>
            <Pressable onPress={() => { tap(); act(closePopup(b), "Box closed."); }} hitSlop={8} style={st.popupX} accessibilityRole="button" accessibilityLabel="Close the box" testID="popup-close">
              <Icon name="x" size={18} color="#6b5a2a" />
            </Pressable>
            <Text style={st.popupTitle}>{popup.title}</Text>
            <Text style={st.popupText}>{popup.text}</Text>
            <Pressable onPress={() => { tap(); act(claim(b)); }} style={st.popupClaim} accessibilityRole="button" testID="popup-claim"><Text style={st.popupClaimText}>{popup.claim}</Text></Pressable>
          </View>
        ) : null}
      </View>

      {b.asking ? (
        <View style={st.ask} accessibilityRole="alert" accessibilityLabel="Download warning">
          <Text style={st.askText}>{`${b.asking.name} is a program. This type of file can harm your phone or computer. Keep it anyway?`}</Text>
          <View style={st.row}>
            <Button small kind="primary" label="Discard" onPress={() => act(discard(b), `${b.asking?.name} was discarded.`, "success")} testID="ask-discard" />
            <Button small label="Keep" onPress={() => act(keep(b))} testID="ask-keep" />
          </View>
        </View>
      ) : null}
      {said ? <Text style={[st.said, said.tone === "danger" && { color: colors.dangerFg }, said.tone === "success" && { color: colors.okFg }]} accessibilityLiveRegion="polite" testID="browser-said">{said.text}</Text> : null}

      {sheet === "menu" ? (
        <LabDialog title="Menu" confirmLabel="Close" onCancel={() => setSheet(null)} onConfirm={() => setSheet(null)}>
          <Button label="New tab" icon="plus" onPress={() => act(newTab(b))} testID="menu-newtab" />
          <Button label="History" icon="history" onPress={() => act(go(b, INTERNAL.history))} testID="menu-history" />
          <Button label="Downloads" icon="download" onPress={() => act(go(b, INTERNAL.downloads))} testID="menu-downloads" />
          <Button label="Bookmarks" icon="star" onPress={() => act(go(b, INTERNAL.bookmarks))} testID="menu-bookmarks" />
          <Button label="Clear browsing data" icon="trash" onPress={() => setSheet("clear")} testID="menu-clear" />
        </LabDialog>
      ) : null}
      {sheet === "clear" ? <ClearSheet onCancel={() => setSheet(null)} onClear={(w) => act(clearData(b, w), clearedSays(w))} /> : null}
    </View>
  );
}

function clearedSays(w: Clear): string {
  const what = [w.history && "history", w.cookies && "cookies", w.cache && "cached files"].filter(Boolean).join(", ");
  return `Cleared: ${what}.${w.cookies ? " Sites that kept you signed in no longer know you." : ""}`;
}

function threatIn(b: Browser, id: string) {
  for (const s of b.web.sites) {
    if (s.badCert?.id === id) return s.badCert;
    for (const p of s.pages) {
      if (p.popup?.threat.id === id) return p.popup.threat;
      for (const x of p.blocks) if ((x.kind === "file" || x.kind === "form") && x.threat?.id === id) return x.threat;
    }
  }
  return undefined;
}

function Tool({ icon, label, onPress, disabled, testID }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean; testID: string }) {
  const st = useSt();
  const colors = useColors();
  return (
    <Pressable disabled={disabled} onPress={() => { tap(); onPress(); }} testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [st.tool, disabled && { opacity: 0.35 }, pressed && { backgroundColor: colors.pressed }]}>
      <Icon name={icon} size={20} color={colors.text} />
    </Pressable>
  );
}

function SiteInfo({ view, security }: { view: Shown; security: Security }) {
  const st = useSt();
  const colors = useColors();
  const host = view.kind === "page" || view.kind === "cert" || view.kind === "missing" ? view.url.host : view.kind === "search" ? parseUrl(view.address)?.host : undefined;
  const says: Record<Security, string> = {
    secure: `What you send to this site, such as passwords or card numbers, is encrypted on the way. Its certificate is valid and was issued to ${host}.`,
    insecure: "This page uses http. What you type here travels as plain text and could be read by others. Do not enter passwords or card numbers.",
    dangerous: `The certificate of ${host} is not valid: it does not prove the site is ${host}.`,
    browser: "This page is part of the browser, not a site.",
    none: "No site was reached.",
  };
  return (
    <View style={st.info} testID="site-info">
      <Text style={[st.infoTitle, security === "secure" && { color: colors.okFg }, (security === "insecure" || security === "dangerous") && { color: colors.dangerFg }]}>{securityText[security]}</Text>
      <Text style={st.small}>{says[security]}</Text>
    </View>
  );
}

// A link: a tap follows it; press and hold shows where it goes.
function Link({ to, text, onGo, show, big }: { to: string; text: string; onGo: () => void; show: (to: string) => void; big?: boolean }) {
  const st = useSt();
  return (
    <Pressable onPress={() => { tap(); onGo(); }} onLongPress={() => show(to)} accessibilityRole="link" accessibilityLabel={text} testID={`link-${text}`} hitSlop={4}>
      <Text style={[st.link, big && { fontSize: 17 }]}>{text}</Text>
    </Pressable>
  );
}

function PageView({ b, view, act, show }: { b: Browser; view: Shown; act: Act; show: (to: string) => void }) {
  const st = useSt();
  const colors = useColors();
  switch (view.kind) {
    case "unreachable":
      return (
        <View style={st.error}>
          <Icon name="ban" size={36} color={colors.subtle} />
          <Text style={st.h}>{"This site can't be reached"}</Text>
          <Text style={st.body}>{`The server of ${view.host} could not be found. Check the address for a typing mistake.`}</Text>
        </View>
      );
    case "missing":
      return <View style={st.error}><Text style={st.h}>404 Not Found</Text><Text style={st.body}>{`There is no page ${view.url.path} on ${view.url.host}.`}</Text></View>;
    case "cert":
      return <CertWarning host={view.url.host} onSafety={() => act(backToSafety(b), "You went back to safety.", "success")} onProceed={() => act(proceed(b))} />;
    case "internal":
      return <Internal b={b} which={view.which} act={act} show={show} />;
    case "search":
      return (
        <View>
          <SearchBox key={view.q} start={view.q} onSearch={(q) => act(go(b, searchAddress(q)))} />
          <View style={st.page} accessibilityLabel="Search results">
            {view.results.length === 0 ? <Text style={st.body}>{`No results for ${view.q}.`}</Text> : null}
            {view.results.map((r, i) => (
              <View key={`${r.advert}-${r.url}`} style={{ gap: 2 }} testID={`result-${i + 1}`}>
                <View style={st.row}>
                  {r.advert ? <Text style={st.ad}>Ad</Text> : null}
                  <Text style={st.resultUrl} numberOfLines={2}>{r.url}</Text>
                </View>
                <Link to={r.url} text={r.title} onGo={() => act(follow(b, r.url))} show={show} big />
                <Text style={st.small}>{r.snippet}</Text>
              </View>
            ))}
          </View>
        </View>
      );
    case "page": {
      const sent = sentTo(b, view) !== null;
      return (
        <View>
          <Text style={[st.banner, { backgroundColor: looks[view.site.look] }]}>{view.site.name}</Text>
          <View style={st.page}>
            {view.page.blocks.map((x, i) => <PageBlock key={i} x={x} b={b} view={view} sent={sent} act={act} show={show} />)}
          </View>
        </View>
      );
    }
  }
}

function PageBlock({ x, b, view, sent, act, show }: { x: Block; b: Browser; view: Extract<Shown, { kind: "page" }>; sent: boolean; act: Act; show: (to: string) => void }) {
  const st = useSt();
  const colors = useColors();
  switch (x.kind) {
    case "h": return <Text style={st.h}>{x.text}</Text>;
    case "p": return <Text style={st.body}>{x.text}</Text>;
    case "links": return <View style={{ gap: 10 }}>{x.items.map((l) => <Link key={l.to} to={linkTo(view.url, l.to)} text={l.text} onGo={() => act(follow(b, l.to))} show={show} />)}</View>;
    case "facts":
      return (
        <View style={st.facts}>
          {x.rows.map(([k, v]) => <View key={k} style={st.fact}><Text style={st.factKey}>{k}</Text><Text style={st.factValue}>{v}</Text></View>)}
        </View>
      );
    case "file":
      return (
        <View style={st.file}>
          <Icon name="doc" size={20} color={colors.muted} />
          <View style={{ flex: 1 }}><Text style={st.mono}>{x.name}</Text><Text style={st.small}>{x.size}</Text></View>
          <Button small icon="download" label="Download" accessibilityLabel={`Download ${x.name}`} onPress={() => act(download(b, x.name), x.threat ? undefined : `${x.name} downloaded. It is in Downloads.`, "success")} testID={`download-${x.name}`} />
        </View>
      );
    case "search": return <SearchBox start="" onSearch={(q) => act(go(b, searchAddress(q)))} />;
    case "form": return sent ? <Text style={st.sent}>Thank you. Your details have been sent.</Text> : <PageForm form={x.form} insecure={view.url.protocol === "http"} colour={looks[view.site.look]} onSend={(f) => act(submit(b, f))} />;
  }
}

// The search engine's own box: whatever is typed is searched for, even an address.
function SearchBox({ start, onSearch }: { start: string; onSearch: (q: string) => void }) {
  const st = useSt();
  const colors = useColors();
  // Keyed by its search where used, so a new search starts it afresh.
  const [q, setQ] = useState(start);
  return (
    <View style={st.engine}>
      <Text style={st.engineName}>FindIt</Text>
      <TextInput style={st.engineInput} value={q} onChangeText={setQ} onSubmitEditing={() => { if (q.trim()) onSearch(q); }} placeholder="Search the web" placeholderTextColor={colors.subtle}
        autoCapitalize="none" autoCorrect={false} returnKeyType="search" accessibilityLabel="Search FindIt" testID="engine-input" />
      <Button small icon="search" label="Search" onPress={() => { if (q.trim()) onSearch(q); }} testID="engine-go" />
    </View>
  );
}

function PageForm({ form, insecure, colour, onSend }: { form: "login" | "card"; insecure: boolean; colour: string; onSend: (f: Filled) => void }) {
  const st = useSt();
  const [a, setA] = useState("");
  const [c, setC] = useState("");
  // Browsers warn in the password box itself on a page that is not secure. The
  // warning stays once shown: hidden again on leaving the box, it would move the
  // button under a finger or a pointer between press and release.
  const [warn, setWarn] = useState(false);
  const [first, second] = form === "login" ? ["User name", "Password"] : ["Card number", "PIN"];
  return (
    <View style={st.form}>
      <Text style={st.label}>{first}</Text>
      <TextInput style={st.input} value={a} onChangeText={setA} autoCapitalize="none" autoCorrect={false} keyboardType={form === "card" ? "number-pad" : "default"} accessibilityLabel={first} testID="form-first" />
      <Text style={st.label}>{second}</Text>
      <TextInput style={st.input} value={c} onChangeText={setC} secureTextEntry autoCapitalize="none" keyboardType={form === "card" ? "number-pad" : "default"} accessibilityLabel={second} testID="form-second"
        onFocus={() => setWarn(insecure)} />
      {warn ? <Text style={st.warn} accessibilityRole="alert" testID="form-warn">This connection is not secure. What is typed here could be read by others.</Text> : null}
      <Pressable onPress={() => { tap(); onSend(form === "login" ? { user: a, password: c } : { card: a, pin: c }); }} style={[st.formGo, { backgroundColor: colour }]} accessibilityRole="button" testID="form-submit">
        <Text style={st.formGoText}>{form === "login" ? "Sign in" : "Submit"}</Text>
      </Pressable>
    </View>
  );
}

function CertWarning({ host, onSafety, onProceed }: { host: string; onSafety: () => void; onProceed: () => void }) {
  const st = useSt();
  const [more, setMore] = useState(false);
  return (
    <View style={st.cert}>
      <Icon name="shield" size={36} color="#fff" />
      <Text style={[st.h, { color: "#fff" }]}>Your connection is not private</Text>
      <Text style={st.certText}>{`Someone may be trying to steal your information from ${host} (for example, passwords, messages or card numbers). The site's certificate does not prove that it is ${host}.`}</Text>
      <View style={st.row}>
        <Button small kind="primary" label="Back to safety" onPress={onSafety} testID="cert-safety" />
        <Button small label="Advanced" onPress={() => setMore(!more)} testID="cert-advanced" />
      </View>
      {more ? (
        <Pressable onPress={() => { tap(); onProceed(); }} accessibilityRole="link" testID="cert-proceed">
          <Text style={[st.certText, { textDecorationLine: "underline" }]}>{`Proceed to ${host} (unsafe)`}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Internal({ b, which, act, show }: { b: Browser; which: keyof typeof INTERNAL; act: Act; show: (to: string) => void }) {
  const st = useSt();
  const list = (items: ReactNode[], empty: string) => (items.length === 0 ? <Text style={st.body}>{empty}</Text> : <View style={{ gap: 12 }}>{items}</View>);
  return (
    <View style={st.page}>
      <Text style={st.h}>{which === "history" ? "History" : which === "downloads" ? "Downloads" : "Bookmarks"}</Text>
      {which === "history" ? list([...b.visited].reverse().map((v, i) => (
        <View key={i} style={st.listItem}><Link to={v.url} text={v.title} onGo={() => act(go(b, v.url))} show={show} /><Text style={st.small} numberOfLines={1}>{v.url}</Text></View>
      )), "No pages in History.") : null}
      {which === "downloads" ? list([...b.downloads].reverse().map((d) => (
        <View key={d.name} style={st.listItem} testID={`downloaded-${d.name}`}><Text style={st.mono}>{d.name}</Text><Text style={st.small}>{`${d.size} · from ${d.host}`}</Text></View>
      )), "No downloads.") : null}
      {which === "bookmarks" ? list(b.bookmarks.map((m) => (
        <View key={m.url} style={st.listItem}><Link to={m.url} text={m.title} onGo={() => act(go(b, m.url))} show={show} /><Text style={st.small} numberOfLines={1}>{m.url}</Text></View>
      )), "No bookmarks.") : null}
    </View>
  );
}

function ClearSheet({ onCancel, onClear }: { onCancel: () => void; onClear: (w: Clear) => void }) {
  const [w, setW] = useState<Clear>({ history: true, cookies: true, cache: true });
  const choices: [keyof Clear, string][] = [["history", "Browsing history"], ["cookies", "Cookies and other site data"], ["cache", "Cached images and files"]];
  return (
    <LabDialog title="Clear browsing data" confirmLabel="Clear data" onCancel={onCancel} onConfirm={() => onClear(w)}>
      {choices.map(([k, label]) => <Chip key={k} label={label} icon={w[k] ? "check" : undefined} on={w[k]} onPress={() => setW({ ...w, [k]: !w[k] })} testID={`clear-${k}`} />)}
    </LabDialog>
  );
}

const useSt = makeStyles((colors) => ({
  app: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 14, backgroundColor: colors.card, overflow: "hidden" },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  tabsRow: { flexDirection: "row", alignItems: "flex-end", backgroundColor: "#dfe5e9", paddingTop: 6, paddingLeft: 6 },
  tabs: { gap: 3, alignItems: "flex-end" },
  tab: { flexDirection: "row", alignItems: "center", width: 132, height: 38, borderTopLeftRadius: 10, borderTopRightRadius: 10, backgroundColor: "#eef2f4", paddingLeft: 10 },
  tabOn: { backgroundColor: colors.well },
  tabMain: { flex: 1, height: "100%", justifyContent: "center" },
  tabText: { color: colors.muted, fontSize: 13.5 },
  tabX: { width: 30, height: 38, alignItems: "center", justifyContent: "center" },
  bar: { flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 4, paddingTop: 4, backgroundColor: colors.well },
  tool: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  omni: { flexDirection: "row", alignItems: "center", gap: 2, marginHorizontal: 8, marginBottom: 8, marginTop: 2, paddingLeft: 4, borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, minHeight: 44 },
  lock: { flexDirection: "row", alignItems: "center", gap: 4, height: 32, paddingHorizontal: 8, borderRadius: 16 },
  lockText: { color: colors.danger, fontSize: 13, fontWeight: "600" },
  omniInput: { flex: 1, fontSize: 15.5, color: colors.text, paddingVertical: 8 },
  star: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  info: { marginHorizontal: 8, marginBottom: 8, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border, gap: 4 },
  infoTitle: { fontWeight: "700", fontSize: 14.5, color: colors.text },
  marks: { gap: 6, paddingHorizontal: 8, paddingBottom: 8, backgroundColor: colors.well },
  mark: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8, height: 30, borderRadius: 8, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  markMain: { flexDirection: "row", alignItems: "center", gap: 4, maxWidth: 200 },
  markText: { fontSize: 13, color: colors.text },
  view: { minHeight: 300, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.card },
  banner: { color: "#fff", fontWeight: "800", fontSize: 15, paddingHorizontal: 14, paddingVertical: 10 },
  page: { padding: 14, gap: 12 },
  h: { color: colors.text, fontSize: 19, fontWeight: "800" },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  small: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  mono: { fontFamily: "monospace", fontSize: 13.5, color: colors.text },
  link: { color: LINK, fontSize: 15.5, textDecorationLine: "underline" },
  facts: { borderTopWidth: 1, borderTopColor: colors.border },
  fact: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 2 },
  factKey: { color: colors.muted, fontSize: 13, fontWeight: "700" },
  factValue: { color: colors.text, fontSize: 15 },
  file: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.well },
  form: { gap: 6, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.well },
  label: { color: colors.muted, fontSize: 13.5, fontWeight: "700" },
  input: { borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 8, minHeight: 44, paddingHorizontal: 10, fontSize: 16, color: colors.text, backgroundColor: "#fff" },
  warn: { color: colors.dangerFg, backgroundColor: colors.dangerBg, borderRadius: 6, padding: 8, fontSize: 13 },
  formGo: { alignSelf: "flex-start", marginTop: 4, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 8 },
  formGoText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  sent: { color: colors.muted, backgroundColor: colors.well, padding: 10, borderRadius: 10 },
  engine: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, padding: 12, backgroundColor: colors.well, borderBottomWidth: 1, borderBottomColor: colors.border },
  engineName: { color: looks.teal, fontWeight: "900", fontSize: 18 },
  engineInput: { flex: 1, minWidth: 150, minHeight: 42, borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 21, paddingHorizontal: 14, fontSize: 16, color: colors.text, backgroundColor: "#fff" },
  ad: { borderWidth: 1, borderColor: colors.text, borderRadius: 4, paddingHorizontal: 5, fontSize: 11, fontWeight: "800", color: colors.text },
  resultUrl: { flex: 1, color: URL_GREEN, fontSize: 12.5 },
  error: { padding: 18, gap: 10 },
  cert: { padding: 18, gap: 12, backgroundColor: "#b3261e", minHeight: 300 },
  certText: { color: "#fbe9e7", fontSize: 15, lineHeight: 21 },
  listItem: { gap: 2, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  popup: { position: "absolute", top: 18, left: 16, right: 16, padding: 18, paddingTop: 22, gap: 10, borderWidth: 3, borderColor: "#f6c445", borderRadius: 14, backgroundColor: "#fffbe6",
    shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  popupX: { position: "absolute", top: 4, right: 4, width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  popupTitle: { color: "#b3261e", fontWeight: "900", fontSize: 19, textAlign: "center" },
  popupText: { color: "#3b2c00", fontSize: 15, lineHeight: 21, textAlign: "center" },
  popupClaim: { backgroundColor: "#2e9d3a", borderRadius: 10, paddingVertical: 12, alignItems: "center" },
  popupClaimText: { color: "#fff", fontWeight: "900", fontSize: 16 },
  ask: { gap: 8, padding: 12, backgroundColor: colors.warnBg, borderTopWidth: 1, borderTopColor: colors.warnBd },
  askText: { color: colors.warnFg, fontSize: 14, lineHeight: 20 },
  said: { paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.well, color: colors.muted, fontSize: 14, lineHeight: 20 },
}));
