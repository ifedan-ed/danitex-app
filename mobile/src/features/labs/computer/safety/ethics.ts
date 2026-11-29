// Copied from web/src/complabs/safety/ethics.ts; keep the two in step.
// Data protection and computer ethics: situations to be judged, each with
// the reason that makes the judgement right. A judgement counts only with
// its reason: "not acceptable, because the copies might carry a virus" is
// the right verdict for the wrong reason, and is marked wrong.
//
// The law is said at a sentence's depth and no further: the Nigeria Data
// Protection Act 2023 (its principles, at school level) and the Cybercrimes
// (Prohibition, Prevention, etc.) Act 2015. No section numbers or penalties
// are given, since those are for a teacher to confirm against the Acts
// (docs/computer-labs.md, "What a Computer Studies teacher should check").
// No React here.

import { shuffled } from '../random';

export type Topic = 'copyright' | 'crime' | 'plagiarism' | 'privacy' | 'data';
export type Verdict = 'acceptable' | 'not';
export const verdictLabel: Record<Verdict, string> = { acceptable: 'Acceptable', not: 'Not acceptable' };

export interface Situation {
  id: string;
  topic: Topic;
  tells: string;
  verdict: Verdict;
  // The right reason first, then a wrong reason for the same verdict, then
  // a reason for the other verdict. Shown shuffled.
  reasons: readonly [string, string, string];
}

export const situations: readonly Situation[] = [
  {
    id: 'piracy', topic: 'copyright', verdict: 'not',
    tells: 'Emeka copies the office suite his uncle bought onto three of his friends\' laptops.',
    reasons: ['The licence lets the buyer use it only as it allows; copies beyond that are piracy, against copyright law.', 'The copies might carry a virus.', 'His uncle paid for it, so it is his to share.'],
  },
  {
    id: 'open-source', topic: 'copyright', verdict: 'acceptable',
    tells: 'Bisi copies LibreOffice, a free and open-source office suite, onto her classmates\' laptops.',
    reasons: ['Its licence lets anyone copy it and share it.', 'Any program that can be downloaded is free to copy.', 'Copying any software for someone else is piracy.'],
  },
  {
    id: 'hacking', topic: 'crime', verdict: 'not',
    tells: 'Tunde guesses his teacher\'s password and changes his own test mark.',
    reasons: ['Getting into a computer system without permission is a crime under the Cybercrimes Act 2015, whatever is done once inside.', 'He might be caught.', 'It was only his own mark, and the password was easy to guess.'],
  },
  {
    id: 'fraud', topic: 'crime', verdict: 'not',
    tells: 'Musa sends text messages to strangers: "You have won ₦500,000. Reply with your bank details to collect it."',
    reasons: ['Tricking people into giving their details to take their money is fraud, a crime under Nigerian law including the Cybercrimes Act 2015.', 'Text messages cost money to send.', 'The people choose to reply, so it is their own fault.'],
  },
  {
    id: 'malware', topic: 'crime', verdict: 'not',
    tells: 'Femi writes a program that deletes files and puts it on the lab computers as a joke.',
    reasons: ['Damaging other people\'s data or computers on purpose is a crime under the Cybercrimes Act 2015, joke or not.', 'The program might not work.', 'It was a joke, and no one was meant to be hurt.'],
  },
  {
    id: 'plagiarism', topic: 'plagiarism', verdict: 'not',
    tells: 'Ngozi copies three paragraphs from a website into her project and hands it in as her own writing.',
    reasons: ['That is plagiarism: someone else\'s work passed off as her own. She should quote it and name the source, or write it in her own words.', 'Websites are often wrong.', 'What is on the internet is free for anyone to use.'],
  },
  {
    id: 'quoting', topic: 'plagiarism', verdict: 'acceptable',
    tells: 'Ngozi quotes one sentence from a website in her project, in quotation marks, with the site\'s name and address.',
    reasons: ['A short quotation, marked and with its source given, is honest use of another\'s words.', 'Everything on the internet is free to use.', 'You may never use anyone else\'s words in your work.'],
  },
  {
    id: 'photo', topic: 'privacy', verdict: 'not',
    tells: 'Kemi posts a photo of a classmate asleep in class to the class WhatsApp group without asking her.',
    reasons: ['A photo of a person is their personal data: sharing it needs their consent, and it can shame and hurt them.', 'Phones are not allowed in class.', 'It was taken in a classroom, where anyone could see her.'],
  },
  {
    id: 'marks-read', topic: 'privacy', verdict: 'not',
    tells: 'A teacher\'s marks sheet has been left open on a lab computer. Musa reads his friends\' marks.',
    reasons: ['Other students\' marks are personal data; that the sheet was left open is not permission to read it.', 'He might be blamed if the teacher sees him.', 'It was open on a shared computer, so anyone may read it.'],
  },
  {
    id: 'marks-told', topic: 'privacy', verdict: 'acceptable',
    tells: 'A teacher\'s marks sheet has been left open on a lab computer. Musa closes it without reading it and tells the teacher.',
    reasons: ['He did not look, and telling the teacher lets the data be kept secure.', 'Teachers reward students who report things.', 'He should have left it open as he found it: it is not his.'],
  },
  {
    id: 'password', topic: 'privacy', verdict: 'not',
    tells: 'Ada\'s friend asks for her school portal password, to check Ada\'s result for her. Ada gives it.',
    reasons: ['Whoever has the password is Ada to the portal, and anything done with it is put down to her. A password is never shared; one that has been shared is changed.', 'The friend might forget it.', 'A good friend can be trusted with it.'],
  },
  {
    id: 'bullying', topic: 'privacy', verdict: 'not',
    tells: 'Several students post insulting comments under a classmate\'s photo every day.',
    reasons: ['It is cyberbullying: it harms her as much as bullying to her face, and the school punishes it the same way.', 'Comments are wrong only when they use bad words.', 'They are only words on the internet.'],
  },
  {
    id: 'minimum', topic: 'data', verdict: 'not',
    tells: 'The form to join the school football club asks for each student\'s religion and parents\' income.',
    reasons: ['Only the data needed for the purpose may be collected (data minimisation, Nigeria Data Protection Act 2023); neither is needed to play football.', 'The form is too long to fill in.', 'A school may collect any data it likes about its own students.'],
  },
  {
    id: 'purpose', topic: 'data', verdict: 'not',
    tells: 'The school sells parents\' phone numbers, collected for emergencies, to a company that sends adverts.',
    reasons: ['Data collected for one purpose may not be used for another the parents were not told of and did not agree to (purpose limitation).', 'The adverts would be annoying.', 'The school collected the numbers, so they belong to it.'],
  },
  {
    id: 'secure', topic: 'data', verdict: 'acceptable',
    tells: 'The school keeps results on a computer with a password, a backup locked away, and only the staff who need them able to open them.',
    reasons: ['Personal data must be kept secure: protected from being seen, changed or lost by those who should not.', 'The computer is new.', 'Results should be pinned up for everyone to see.'],
  },
  {
    id: 'consent', topic: 'data', verdict: 'acceptable',
    tells: 'The school puts photos of the inter-house sports on its website, only of students whose parents agreed on the consent form.',
    reasons: ['Consent was asked for and given, and those who did not give it were left out.', 'Sports photos are not personal data.', 'A school may never put students\' photos on its website.'],
  },
  {
    id: 'access', topic: 'data', verdict: 'acceptable',
    tells: 'A student asks the school to show her the personal data it holds about her, and the school shows her.',
    reasons: ['The Nigeria Data Protection Act 2023 gives a person the right to see the personal data held about them.', 'She is a prefect.', 'School records are for staff only.'],
  },
  {
    id: 'accuracy', topic: 'data', verdict: 'acceptable',
    tells: 'A parent says her son\'s date of birth is wrong in the school records, and the clerk corrects it.',
    reasons: ['Personal data must be kept accurate, and a person may have wrong data about them corrected.', 'The parent might complain to the principal.', 'Records, once made, must never be changed.'],
  },
];

export const situationOf = (id: string) => situations.find((s) => s.id === id) as Situation;

export interface Judged { verdict?: Verdict; reason?: string }
export const rightReason = (s: Situation) => s.reasons[0];
export const isRight = (s: Situation, j: Judged | undefined) => j?.verdict === s.verdict && j.reason === rightReason(s);

// The reasons in an order fixed by the seed, so a screen does not reorder
// them as it is drawn and a test knows them.
export const reasonsShown = (s: Situation, seed: number) => shuffled(s.reasons, seed + s.id.length * 7);

// A round: so many situations, at least one from each topic when there are
// enough, in an order fixed by the seed.
export function round(seed: number, n: number): Situation[] {
  const topics: Topic[] = ['copyright', 'crime', 'plagiarism', 'privacy', 'data'];
  const firsts = topics.map((t, i) => shuffled(situations.filter((s) => s.topic === t), seed + i)[0] as Situation);
  const rest = shuffled(situations.filter((s) => !firsts.includes(s)), seed + 11);
  return shuffled([...firsts, ...rest].slice(0, n), seed + 23);
}

// What the learn stage says about the law and the ethics, at school level.
export const principles: readonly { name: string; is: string }[] = [
  { name: 'Lawful, fair and open', is: 'Say what data is collected and why; collect it on a lawful basis, such as the person\'s consent.' },
  { name: 'Purpose', is: 'Use data only for the purpose it was collected for.' },
  { name: 'Minimum data', is: 'Collect only what that purpose needs.' },
  { name: 'Accuracy', is: 'Keep it correct and up to date; correct it when told it is wrong.' },
  { name: 'Not kept for ever', is: 'Keep it only as long as the purpose needs.' },
  { name: 'Security', is: 'Protect it from being seen, changed or lost: passwords, locked rooms, backups, only those who need it.' },
  { name: 'Accountability', is: 'Whoever holds the data answers for following these.' },
];

export const ethicsNotes: readonly { name: string; is: string }[] = [
  { name: 'Nigeria Data Protection Act 2023', is: 'Protects personal data (anything that identifies a living person: name, photo, phone number, results). It sets the principles above, gives each person rights over data about them (to see it, to have it corrected), and set up the Nigeria Data Protection Commission to enforce them.' },
  { name: 'Cybercrimes Act 2015', is: 'The Cybercrimes (Prohibition, Prevention, etc.) Act 2015 makes crimes of, among others, getting into a computer system without permission, interfering with computer data or systems, and computer-related fraud.' },
  { name: 'Copyright and software', is: 'A program is protected by copyright like a book. Buying it buys a licence to use it as the licence says; copying it beyond that is piracy. Free and open-source software has a licence that allows copying.' },
  { name: 'Plagiarism', is: 'Passing off another person\'s work as your own. Quote with quotation marks and name the source, or put the idea in your own words and still name the source.' },
  { name: 'Computer ethics', is: 'Do not use a computer to harm others, read their files, use their work or data without permission, or waste shared resources.' },
];
