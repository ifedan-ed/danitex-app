// The forum's rules the phone holds before it asks (features/learn/compose,
// forum, embeds, forumPreview): where a tool puts its piece, what a maths
// key writes, @mentions, what a post or a picture may be, how a
// notification reads and where it opens, and who may do what in a group.
import { applyMention, inMaths, insertBlock, insertMath, MATH_KEYS, mentionAt, mentionChoices, pictureMarkdown, pictureRefusal, postProblems, quoteLine } from "@/features/learn/compose";
import { codeShown, groupProblems, inviteLink, memberActions, nameProblems, notificationLine } from "@/features/learn/forum";
import { splitEmbeds } from "@/features/learn/embeds";
import { missingCards } from "@/features/learn/forumPreview";

jest.mock("@/api/client", () => ({ api: {} }));

const key = (id: string) => MATH_KEYS.find((k) => k.id === id)!;
// The text after an edit, with | where the cursor stands.
const after = (value: string, k: string) => {
  const start = value.indexOf("[") >= 0 ? value.indexOf("[") : value.indexOf("|");
  const end = value.indexOf("]") >= 0 ? value.indexOf("]") - 1 : start;
  const plain = value.replace(/[[\]|]/g, "");
  const e = insertMath(plain, { start, end }, key(k));
  return e.text.slice(0, e.caret) + "|" + e.text.slice(e.caret);
};

test("a block goes in at the cursor, on lines of its own", () => {
  expect(insertBlock("Look at this", 12, "{{gif abcde}}")).toEqual({ text: "Look at this\n\n{{gif abcde}}\n", caret: 28 });
  expect(insertBlock("A\n\nB", 3, "{{video 4}}")).toEqual({ text: "A\n\n{{video 4}}\nB", caret: 15 });
  expect(insertBlock("", 0, "x").text).toBe("x\n");
  expect(pictureMarkdown("forum/ab.png", "my [graph]")).toBe("![my graph](forum/ab.png)");
  expect(pictureMarkdown("forum/ab.png", "  ")).toBe("![Picture](forum/ab.png)");
});

test("maths keys write between dollars in the words, as they are inside maths", () => {
  expect(after("Find |", "frac")).toBe("Find $\\frac{|}{}$");
  expect(after("Find $x|$", "power")).toBe("Find $x^{|}$");
  expect(after("Area is $\\pi|$", "theta")).toBe("Area is $\\pi\\theta|$");
  expect(after("$\\pi|x$", "pm")).toBe("$\\pi\\pm |x$");
  expect(after("so [x+1] here", "sqrt")).toBe("so $\\sqrt{x+1}$| here");
  expect(after("so [2] here", "power")).toBe("so $2^{|}$ here");
  expect(after("hi |", "inline")).toBe("hi $|$");
  expect(after("hi [a+b]", "inline")).toBe("hi $a+b$|");
  expect(after("costs \\$5 |", "times")).toBe("costs \\$5 $\\times$|");
  expect(inMaths("$$x + |", 7)).toBe(true);
  expect(inMaths("$$x$$ |", 6)).toBe(false);
});

test("an @ being typed offers the people the screen knows, and finishes as @handle", () => {
  expect(mentionAt("thanks @ad", 10)).toEqual({ start: 7, query: "ad" });
  expect(mentionAt("@", 1)).toEqual({ start: 0, query: "" });
  expect(mentionAt("mail me@ad", 10)).toBeNull();
  const people = [{ handle: "ada_o", name: "Ada Obi" }, { handle: "ben", name: "Ben Ade" }, { handle: "ada_o", name: "Ada Obi" }, { handle: "me1", name: "Me" }];
  expect(mentionChoices(people, "ad", "me1").map((p) => p.handle)).toEqual(["ada_o", "ben"]);
  expect(mentionChoices(people, "", "me1").map((p) => p.handle)).toEqual(["ada_o", "ben"]);
  expect(applyMention("thanks @ad and", { start: 7, query: "ad" }, "ada_o")).toEqual({ text: "thanks @ada_o and", caret: 14 });
});

test("a post and a picture are checked as the server checks them", () => {
  expect(postProblems({ title: "Hi", body: "" }, 100, true)).toEqual(["Give the thread a title of at least 3 characters.", "Write something first."]);
  expect(postProblems({ body: "₦".repeat(11) }, 10, false)[0]).toMatch(/at most 10 characters; this one is 11/);
  expect(postProblems({ body: "fine" }, 0, false)).toEqual([]);
  expect(pictureRefusal({ name: "a.heic", type: "image/heic", size: 10 }, 0)).toBe("Add a picture (PNG, JPEG or WebP).");
  expect(pictureRefusal({ name: "a.jpg", type: "image/jpeg", size: 6 << 20 }, 5 << 20)).toMatch(/larger than the 5 MB/);
  expect(pictureRefusal({ name: "a.jpg", type: "image/jpeg", size: 100 }, 5 << 20)).toBeNull();
  expect(quoteLine("**Hi** there\n\n{{question 3}}\n![p](forum/x.png) see [this](https://x.y)")).toBe("Hi there see this");
  expect(quoteLine("a".repeat(100), 10)).toBe("aaaaaaaaaa…");
});

test("a picture in a post is its own piece, outside code only", () => {
  const key = `forum/${"a".repeat(64)}.png`;
  expect(splitEmbeds(`Here:\n![my graph](${key}) and after\n\`\`\`\n![x](${key})\n\`\`\``)).toEqual([
    { kind: "text", text: "Here:" },
    { kind: "picture", key, alt: "my graph" },
    { kind: "text", text: " and after\n```\n![x](" + key + ")\n```" },
  ]);
  expect(splitEmbeds("![x](forum/nothex.png)")).toEqual([{ kind: "text", text: "![x](forum/nothex.png)" }]);
});

test("the preview asks only for the cards the thread does not carry", () => {
  expect(missingCards("{{question 3}}\n{{question 3}}\n{{reading 2}}\n{{video 9}}", { questions: { 3: {} } as never, videos: {} as never }))
    .toEqual({ questions: [], readings: [2], videos: [9] });
});

test("a notification reads as the website's and opens the app's screen", () => {
  const n = { id: 1, kind: "reply", actor: "Ada", thread_id: 5, thread_title: "Moles", post_id: 77, group_id: null, group_name: "", read_at: null, created_at: "" } as unknown as Parameters<typeof notificationLine>[0];
  expect(notificationLine(n)).toEqual({ text: "Ada replied to “Moles”", route: "/forums/thread/5?post=77" });
  expect(notificationLine({ ...n, kind: "accepted", post_id: null } as typeof n)).toEqual({ text: "Ada accepted your answer in “Moles”", route: "/forums/thread/5" });
  expect(notificationLine({ ...n, kind: "group_request", group_id: 3, group_name: "SS3 Physics" } as typeof n)).toEqual({ text: "Ada asked to join SS3 Physics", route: "/forums/group/3" });
  expect(notificationLine({ ...n, kind: "group_joined", actor: null, group_id: 3, group_name: "" } as typeof n).text).toBe("You are in: the group");
});

test("names, groups and who may do what to a member", () => {
  expect(nameProblems("Ada O", "ada_o")).toEqual([]);
  expect(nameProblems("a@b.com", "Ada")).toEqual(["Never use your email address as your name.", "A handle is 3 to 30 lowercase letters, digits and underscores."]);
  const owner = { my_role: "owner" as const, manage: true };
  const admin = { my_role: "admin" as const, manage: true };
  expect(memberActions(owner, { role: "member" })).toEqual(["admin", "owner", "remove"]);
  expect(memberActions(owner, { role: "admin" })).toEqual(["member", "owner", "remove"]);
  expect(memberActions(owner, { role: "owner" })).toEqual([]);
  expect(memberActions(admin, { role: "member" })).toEqual(["remove"]);
  expect(memberActions(admin, { role: "admin" })).toEqual([]);
  expect(groupProblems({ name: "SS", max_members: 1, subject_ids: [1, 2, 3, 4, 5, 6] }, 50)).toHaveLength(3);
  expect(groupProblems({ name: "SS3 Physics", max_members: 20, subject_ids: [] }, 50)).toEqual([]);
  expect(codeShown("ABCDEFGHJK")).toBe("ABCDE-FGHJK");
  // The shared link is the website's invite page, which the app opens too.
  expect(inviteLink("app.danitex.org", "ABCDEFGHJK")).toBe("https://app.danitex.org/forums/invites/ABCDE-FGHJK");
});
