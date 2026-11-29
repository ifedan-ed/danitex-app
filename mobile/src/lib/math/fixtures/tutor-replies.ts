// Tutor answers as the tutor wrote them (production, 2026-11-14), for the
// Markdown tests: the "reserved" answer is the one whose table showed as raw
// pipes in the app; the teeth answer has a three-column table and display
// maths. KITCHEN_SINK holds what the tutor writes less often, so every
// element the renderer draws is held by a test.

/** Words and expressions: the "Why the other three fail" table. */
export const RESERVED = "I'll pull up the question and its explanation first.\n\n# Question 88164 — \"reserved\"\n\nLet's go through it the way you should in the exam.\n\n## Step 1: Read the sentence in context\n\n> \"Mr. Bassey was a **reserved** man. In the staff room he ate his rice by the window, answered greetings with a nod, and kept his opinions, like his chalk, in his shirt pocket.\"\n\nNotice the pattern: the **first sentence makes a claim**, and the **second sentence gives examples** of that claim. So the examples are your dictionary. Whatever \"reserved\" means, the details that follow must be showing it.\n\n## Step 2: Collect the evidence\n\n- He ate **by the window** — alone, apart from others.\n- He **answered greetings with a nod** — not with words.\n- He **kept his opinions in his shirt pocket** — a picture of opinions not brought out and shared.\n\nAll three point one way: a man who **holds himself back** and **says little**.\n\n## Step 3: Confirm with the contrast\n\nThe last sentence says that when this man spoke for ten minutes, the others \"**put down their pens**.\" Why would that surprise them? Only because it is *unlike* him. The contrast confirms the meaning.\n\n## Step 4: Substitute and test\n\nPut the answer back in: *\"Mr. Bassey was a restrained man.\"* Does the passage still make sense? Yes — restrained means held back, controlled in manner. That fits perfectly.\n\n## Why the other three fail\n\n| Option | Why it's wrong |\n|---|---|\n| **Booked** | True of a seat or a table, not a person. Nothing in the passage is about arrangements. |\n| **Set aside** | A real sense (money reserved for a purpose), and he does sit apart — but nobody has *put him aside*. The passage describes how **he behaves**, not what was done to him. |\n| **Suspicious** | You might *imagine* a quiet man is distrustful, but the passage gives no evidence that he doubts anyone. Never choose a meaning the passage doesn't support. |\n\n## The two exam habits to take away\n\n1. **Context defines the word.** When a sentence makes a general statement about a character and the next sentence gives examples, the examples are the definition.\n2. **Ask what the word describes.** Here it describes a *person*. Any sense that only works for *things* (a seat, funds) can be eliminated straight away — that alone removes two options and leaves you choosing between two.\n\nWant to test yourself on more questions like this? I can set a short quiz on **Words and expressions as used in a passage**.";

/** Teeth: a three-column table, display maths, lists. */
export const TEETH = "I'll pull up the stored explanation for that question first.\n\nGood question — this one is really testing whether you know the **four types of teeth and their jobs**, not just the labels. Let's go through it.\n\n## The key idea: form follows function\n\nEach tooth type is shaped for a particular job. Learn the shape and the job together, and the label question becomes easy.\n\n| Tooth | Shape | Job |\n|---|---|---|\n| **Incisors** | Chisel-shaped, flat edge | Cutting and biting off food |\n| **Canines** | Pointed, cone-shaped | **Tearing** food |\n| **Premolars** | Broad, with cusps | Crushing and grinding |\n| **Molars** | Broad, larger cusps | Crushing and grinding |\n\n## Why the answer is II\n\nThe question asks for the teeth used for **tearing**. Tearing needs a sharp point that can hook into food and pull it apart — that is the **canine**. In the standard diagram of the human jaw, the pointed canines are labelled **II**, so the answer is **II**.\n\nA quick way to remember the order, going from the front of the mouth backwards:\n\n$$\\text{Incisors} \\rightarrow \\text{Canines} \\rightarrow \\text{Premolars} \\rightarrow \\text{Molars}$$\n\nSo in most labelled diagrams: I = incisors, II = canines, III = premolars, IV = molars.\n\n## Why the others are wrong\n\n- **I (incisors)** — these are the flat, chisel-shaped front teeth. They **cut** food, they don't tear it. Think of biting into a piece of suya or an orange — that's incisors cutting.\n- **III (premolars)** — broad surfaces with cusps, made for **crushing and grinding**, not tearing.\n- **IV (molars)** — the big broad back teeth, also for **crushing and grinding**. These are the ones doing the work when you chew eba or rice properly.\n\n## Exam technique for this type of question\n\n1. **Read the stem twice.** Notice it says *tearing*, not *cutting* or *grinding*. One word changes the answer.\n2. **Match the verb to the tooth.** Tearing → canine. Cutting → incisor. Grinding → premolar/molar. This is a favourite JAMB and WAEC trick.\n3. **If the diagram is given, count from the front.** The pointed ones are always the canines, and they sit just beside the incisors.\n4. **Don't rush the label.** If you know the *type* but mix up the *label*, you still lose the mark — so check the diagram carefully.\n\nWould you like to try a few practice questions on teeth and digestion so this sticks? I can set up a short quiz for you.";

export const KITCHEN_SINK = [
  "# Heading one",
  "## Heading two",
  "### Heading three",
  "#### Heading four",
  "##### Heading five",
  "###### Heading six",
  "",
  "Words in **bold**, *italic*, ***both***, ~~struck out~~ and `code`, with $x^2 + 1$ inline.",
  "A line broken",
  "here, and a [link](https://danitex.org/learn) and https://example.com/page.",
  "",
  "1. First, with $\\frac{1}{2}$",
  "2. Second",
  "   - nested bullet",
  "     - nested again",
  "",
  "- [ ] still to do",
  "- [x] done",
  "",
  "| Quantity | Formula | Unit |",
  "|:--|:-:|--:|",
  "| Speed | $v = \\frac{d}{t}$ | m/s |",
  "| Force | $F = ma$ | N |",
  "",
  "> A quote with $E = mc^2$ inside.",
  "",
  "---",
  "",
  "```python",
  "print('$5 is not maths')",
  "```",
  "",
  "$$",
  "a^2 + b^2 = c^2",
  "$$",
  "",
  "It costs $5 and $10, and \\$ is a dollar. <b>raw html</b>",
  "",
  "![A diagram](https://tracker.example/pixel.png)",
].join("\n");
