// Copied from web/src/complabs/catalogue.ts (the computer labs that are
// built, docs/computer-labs.md); keep the two in step. Every lab is worked
// in the app. Added here: what a phone changes about a lab that was made
// for a keyboard and a mouse (`onPhone`), said at the top of the lab, so the
// learner knows where a desktop computer differs.

export type LabId = 'inside' | 'boot' | 'basics' | 'files' | 'safety' | 'word' | 'sheets' | 'databases' | 'slides' | 'graphics' | 'email' | 'browser' | 'networks' | 'flowcharts' | 'python' | 'go' | 'gates' | 'bases' | 'linux';

export interface LabInfo {
  id: LabId;
  name: string;
  summary: string;
  // What the learner does, in a few words, for the card.
  does: string;
  // The syllabus topics it serves.
  topics: readonly string[];
  // What "mastered" means here, said to the learner.
  mastery: string;
}

export const labs: readonly LabInfo[] = [
  {
    id: 'inside', name: 'Inside the computer',
    summary: 'Open the system unit, learn what each part does, fit the parts yourself, then switch it on.',
    does: 'Fit the motherboard, CPU, RAM, drive and power supply; plug in the devices',
    topics: ['Computer hardware', 'The system unit', 'Memory and storage', 'Booting'],
    mastery: 'Build the computer with no help and no wrong move, then find every part and port asked for on an unlabelled drawing.',
  },
  {
    id: 'boot', name: 'Booting',
    summary: 'Follow a computer from the power button to the desktop, change the boot order in the BIOS setup, and tell where a start-up has failed.',
    does: 'Step through the boot sequence, set the boot device, choose between shut down, restart and sleep',
    topics: ['Booting: cold and warm', 'Power-on self-test', 'BIOS', 'Shutting down'],
    mastery: 'The boot sequence in order, a boot device set in the BIOS setup and five questions on faults and on starting and stopping, all right in one go.',
  },
  {
    id: 'basics', name: 'Computer basics',
    summary: 'Use the mouse, the keyboard, the desktop and its windows; shut down properly; and learn to type without looking.',
    does: 'Click, double-click, right-click and drag; work windows; find keys and shortcuts; type against the clock',
    topics: ['Input devices', 'Basic computer operations', 'The desktop', 'Keyboard and typing'],
    mastery: 'A desktop job and a line corrected with no help, eight keys and shortcuts found, and a passage typed at 20 words a minute with 95% accuracy, all in one go.',
  },
  {
    id: 'files', name: 'Files and folders',
    summary: 'Work a file manager as on a real computer: make folders, rename, move, copy, delete and restore.',
    does: 'Organise real-looking files; your work is checked from where the files end up',
    topics: ['Operating system', 'File management', 'Data security: backup'],
    mastery: 'Finish three tasks you have not seen, with no hints and no checklist, each right the first time you ask for it to be checked.',
  },
  {
    id: 'safety', name: 'Computer safety and ethics',
    summary: 'Set up a workstation and a computer room safely, keep viruses out, make passwords that hold, and look after other people\'s data.',
    does: 'Set up a workstation and a computer room; clean an infected computer; make strong passwords; judge situations with the reason',
    topics: ['Safety measures', 'Computer room management', 'Computer virus', 'Data security and protection', 'Computer ethics'],
    mastery: 'A workstation and a computer room set right, an infected computer cleaned with up-to-date definitions, a password that meets a policy you are not shown, and six situations judged with the right reason, all unaided and in one go.',
  },
  {
    id: 'word', name: 'Word processing',
    summary: 'Type, correct and format a document; add lists and a table; set up the page; save it and print it. It ends with a formal letter.',
    does: 'Work a word processor: bold, fonts, alignment, bullets, tables, margins, header and footer, save as, print preview',
    topics: ['Word processing', 'Formatting a document', 'Page setup', 'Saving and printing'],
    mastery: 'A notice and a formal letter laid out exactly as asked, with no hints and no checklist, each right the first time it is checked.',
  },
  {
    id: 'sheets', name: 'Spreadsheets',
    summary: 'Enter data, write formulas with SUM, AVERAGE, MAX, MIN and IF, copy them with relative and absolute references, format, sort and chart.',
    does: 'Work a live worksheet whose formulas really calculate; finish with a class result sheet',
    topics: ['Spreadsheet', 'Formulas and functions', 'Cell references', 'Charts'],
    mastery: 'A sales sheet and a class result sheet completed with formulas, formats, a sort and a chart, with no hints and no checklist, each right the first time it is checked.',
  },
  {
    id: 'databases', name: 'Databases',
    summary: 'Design a table, enter records in a datasheet and a form, set a primary key, sort and filter, find what you want with a query by example or in SQL, and relate two tables.',
    does: 'Design tables, enter records through a form, sort, filter, query and relate a real database',
    topics: ['Database management system', 'Tables, fields and records', 'Data types and keys', 'Queries and SQL', 'Relational model'],
    mastery: 'A table designed and filled, three queries answered on one table, and two tables related and queried, on databases you have not seen, with no hints and each right the first time it is checked.',
  },
  {
    id: 'slides', name: 'Presentations',
    summary: 'Build a slide show: slides and their layouts, titles and points, a picture, transitions, the slide sorter, and presenting it.',
    does: 'Add and arrange slides, type into placeholders, insert a picture, set transitions, run the show',
    topics: ['Presentation package', 'Slides and layouts', 'Transitions', 'Slide show'],
    mastery: 'A five-slide presentation built from a brief, in order, with its picture and transitions, and shown from start to end, with no hints and right the first time it is checked.',
  },
  {
    id: 'graphics', name: 'Graphics',
    summary: 'Paint with pixels, draw with shapes, and see what resolution and file size have to do with each other.',
    does: 'Paint on a grid of pixels, draw and arrange shapes, work out resolution and file size',
    topics: ['Graphics packages', 'Bitmap and vector', 'Pixels and resolution', 'File formats and compression'],
    mastery: 'An unseen picture painted pixel for pixel, a drawing made to a brief, and four questions on resolution, colour depth, file size and formats, all right in one go.',
  },
  {
    id: 'email', name: 'Email and phishing',
    summary: 'Write, reply, forward and attach in a mail program, use To, Cc and Bcc rightly, and tell a phishing email from a real one by its signs.',
    does: 'Compose, reply, forward and attach; Cc and Bcc; sort an inbox; spot phishing',
    topics: ['Electronic mail', 'Internet', 'Data security'],
    mastery: 'A message sent and one answered as a brief asks, and an inbox of eight sorted with every phishing email reported by a sign it shows, unaided and in one go.',
  },
  {
    id: 'browser', name: 'The browser',
    summary: 'Use a web browser on a made-up web: addresses and their parts, links, tabs, search, bookmarks, history and downloads; and tell a safe site from an unsafe one.',
    does: 'Type addresses, follow links, use tabs and bookmarks, search, download, refuse what is unsafe',
    topics: ['Internet and the World Wide Web', 'Web browser', 'Search engines', 'Safety online'],
    mastery: 'Four jobs on a web you have not seen (a fact found and bookmarked, the right file downloaded, an unsafe page refused, an address taken apart), unaided, each right the first time it is checked.',
  },
  {
    id: 'networks', name: 'Networks',
    summary: 'Build networks from computers, switches, routers and cables, in star, bus, ring and mesh, and watch a packet find its way.',
    does: 'Drag devices onto a desk, join them with the right cable, send packets, cut cables, find faults',
    topics: ['Networking', 'Network topologies', 'Network devices', 'Transmission media', 'LAN, MAN, WAN and PAN'],
    mastery: 'A network built to a brief, a fault found and mended without touching what is sound, and five networks named LAN, MAN, WAN or PAN, all right in one go.',
  },
  {
    id: 'linux', name: 'Inside Linux',
    summary: 'Use an Ubuntu computer: the GNOME desktop, Files, the terminal, installing software safely, accounts and updates, and what Linux is.',
    does: 'Work windows and workspaces; manage files in Files and in the terminal; install with apt, Flatpak and Software; add accounts; update and restart',
    topics: ['Operating system', 'Command-line and graphical interfaces', 'File management', 'Installing software', 'Data security', 'Open-source software'],
    mastery: 'A desktop set up, files organised, a terminal job, software installed safely and an account set up, all on a computer you have not seen, then its kernel found and eight questions answered, all right in one go.',
  },
  {
    id: 'flowcharts', name: 'Flowcharts and algorithms',
    summary: 'Draw flowcharts with the standard symbols, run them a step at a time watching every variable, and fill trace tables.',
    does: 'Place and join the symbols, write their statements, run the chart, fill trace tables',
    topics: ['Algorithms', 'Flowcharts', 'Pseudocode', 'Trace tables'],
    mastery: 'Two problems you have not seen, each drawn as a flowchart that gives the right output on every test, and a trace table filled without a slip, each right the first time it is handed in.',
  },
  {
    id: 'python', name: 'Programming in Python',
    summary: 'Write real programs and run them here: variables, input and output, if and else, loops, lists and functions.',
    does: 'Type a program, run it, read what it prints; each task is marked by tests on your own program',
    topics: ['Algorithms', 'Programming', 'Variables and data types', 'Selection and loops'],
    mastery: 'Three programs you have not met, written from an empty editor with no hints, each passing every one of its tests the first time it is handed in.',
  },
  {
    id: 'go', name: 'Programming in Go',
    summary: 'Write real Go programs and run them here: types, input, if and else, for loops, slices, maps and functions, and the errors Go gives before a program runs.',
    does: 'Type a program, run it, read what it prints or why Go refused it; each task is marked by tests on your own program',
    topics: ['Algorithms', 'Programming', 'Variables and data types', 'Selection and loops'],
    mastery: 'Four programs you have not met, written from an empty editor with no hints, each passing every one of its tests the first time it is handed in.',
  },
  {
    id: 'gates', name: 'Logic gates',
    summary: 'Switch the inputs of AND, OR, NOT, NAND, NOR, XOR and XNOR, complete truth tables and build circuits.',
    does: 'Flip switches, watch the lamp, fill truth tables, choose gates to build a circuit',
    topics: ['Logic circuits', 'Truth tables', 'Alternative logic gates', 'Boolean expressions'],
    mastery: 'Two gates, one three-input circuit and one circuit to build, every row right at the first check.',
  },
  {
    id: 'bases', name: 'Number bases',
    summary: 'Binary, octal, decimal and hexadecimal: see the place values, do the divisions, convert and add.',
    does: 'Set bits on a place-value board, work the division ladder, convert both ways',
    topics: ['Number systems', 'Data representation', 'Binary arithmetic'],
    mastery: 'Ten mixed conversions and additions in a row, all right, with no method shown.',
  },
];

/** Where a phone differs from the computer a lab is about. A lab not
 * named here is the same on both. */
export const onPhone: Partial<Record<LabId, string>> = {
  basics: 'A tap is a click, two quick taps a double-click, and press and hold the right button; the keys are found and struck on a drawn keyboard. Typing is on the phone’s own keyboard, or a Bluetooth one, which is the way to learn the finger positions.',
  word: 'A paragraph is tapped on the page and typed in the box over it, where a desktop program types in the page itself; several paragraphs are chosen with More paragraphs and a tap on the last, where a mouse would drag down them. The commands and what they do are a desktop word processor’s.',
  sheets: 'Tap a cell to choose it and type in the formula bar; a range is chosen with Select a range and a second tap, where a mouse would drag. The formulas are the ones a desktop spreadsheet takes.',
  slides: 'Slides are reordered with Move earlier and Move later, where a mouse would also drag them; the show is moved on by a tap, as by a click.',
  databases: 'The objects are a row of chips above the open table or query, and each drop-down is a sheet of choices; the datasheet and the query grid slide sideways under a finger. The database and its SQL are a desktop program’s and run here with no connection.',
  graphics: 'A finger is the mouse: drag to paint or draw a shape, tap a pixel or tap for a standard-size shape, and a line or rectangle can be made by tapping its two ends; Add to selection and taps choose several objects, where a mouse would Shift and click.',
  email: 'A link is pressed and held to see where it really goes, where a mouse would point at it; the folders, the list and the message take turns on the screen.',
  browser: 'The browser is laid out as on a computer, with its tabs and bookmarks bar, which a phone’s own browser keeps behind its menu; a link’s address is seen by pressing and holding it.',
  networks: 'Devices are dragged or tapped onto the desk and joined by a finger; every drag has taps that do the same.',
  flowcharts: 'A symbol is placed with a tap on the palette and a tap on the canvas, and moved by dragging it; a line is drawn with Line from here (or Yes line, No line) and a tap on the next symbol, where a mouse would drag from the symbol.',
  safety: 'Numbers are set with − and + a step at a time, where a computer has sliders.',
  python: 'Real Python runs here, on the phone itself. Its keyboard hides the symbols a program needs, so they are on a row of keys above it; a Bluetooth keyboard makes longer programs easier.',
  linux: 'The dock is along the bottom and one window fills the screen at a time. Press and hold for what a right-click opens. The phone’s keyboard types into the terminal, with Tab, the Up arrow and Ctrl+C on a row of keys under it.',
  go: 'Real Go runs here, on the phone itself. Its keyboard hides the symbols a program needs, so they are on a row of keys above it; a Bluetooth keyboard makes longer programs easier.',
};

export const computerLabsRoute = "/learn/labs/computer";
export const computerLabRoute = (id: LabId) => `${computerLabsRoute}/${id}`;

// The SQL and spreadsheet practicals, as on the website
// (web/src/complabs/catalogue.ts): the practical suite narrowed to the
// subjects whose practicals are worked on a computer, not at a bench. The
// suite says which subjects have practicals and how many; these slugs only
// say which are computing, which the bank does not record. A slug here
// with no practicals yet is simply not shown.
export const computerPracticalsRoute = `${computerLabsRoute}/practicals`;
export const computingSubjects: readonly string[] = ["data-processing", "computer-studies"];

export function labOf(id: string | undefined): LabInfo | undefined {
  return labs.find((l) => l.id === id);
}
