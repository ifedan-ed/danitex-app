// Copied from web/src/complabs/email/inbox.ts; keep the two in step.
// The people and the messages of the email lab. The learner is Ada Obi,
// class captain of SS2B at Unity College, Ibadan, as in the other labs.
//
// Every organisation, address and link here is invented for the lab: the
// school's domain is under .sch.ng, the Nigerian second-level domain for
// schools; the bank (Crestline Bank) and the network (Lumen Mobile) are
// made up, so no real company's brand is imitated. WAEC and JAMB appear
// only as the names a phishing message hides behind, which is how learners
// will meet them; their real addresses are never used.
//
// The phishing messages are written as real ones are, each with the signs
// listed in its truth and no others: the lab marks a report right when it
// names one or more of those signs and nothing else, so a sign must be
// listed whenever a careful reader could fairly point to it, and must not
// be when the message does not show it. A message with only one sign (an
// .exe attachment from an ordinary-looking sender; a friend's own address
// asking for money) is there so that "the sender" or "hurry" cannot be
// ticked on every message.

import type { Person, Seed, Truth } from './mail';

const school = (local: string) => `${local}@unitycollege.sch.ng`;
const postbox = (local: string) => `${local}@postbox.ng`;

export const people = {
  bello: { name: 'Mr Tunde Bello', address: school('t.bello') },
  adeyemi: { name: 'Mrs Funke Adeyemi', address: school('f.adeyemi') },
  principal: { name: 'Dr Grace Okon', address: school('principal') },
  vp: { name: 'Mr Musa Danjuma', address: school('vp.academics') },
  office: { name: 'Unity College Office', address: school('office') },
  library: { name: 'School Library', address: school('library') },
  chioma: { name: 'Chioma Eze', address: postbox('chioma.eze') },
  tunde: { name: 'Tunde Adebayo', address: postbox('tunde.ade') },
  emeka: { name: 'Emeka Nwosu', address: postbox('emeka.nwosu') },
  halima: { name: 'Halima Yusuf', address: postbox('halima.yusuf') },
  david: { name: 'David Etim', address: postbox('david.etim') },
  ifeoma: { name: 'Ifeoma Okafor', address: postbox('ifeoma.okafor') },
  mum: { name: 'Mrs Ngozi Obi', address: postbox('ngozi.obi') },
  bank: { name: 'Crestline Bank', address: 'alerts@crestlinebank.com' },
  telco: { name: 'Lumen Mobile', address: 'care@lumenmobile.ng' },
} satisfies Record<string, Person>;

const p = people;
export const ada = 'ada.obi@postbox.ng';
// SS2B's prefects, who get the teachers' messages to "all prefects".
export const prefects = [ada, p.chioma.address, p.tunde.address, p.emeka.address];
export const parents = ['kemi.balogun@postbox.ng', 'a.ibrahim@postbox.ng', 'john.okoro@postbox.ng', 'nkechi.uzo@postbox.ng', 'bayo.lawal@postbox.ng', 'esther.udo@postbox.ng'];
export const captains = ['musa.garba@postbox.ng', 'grace.akpan@postbox.ng', 'sola.ogun@postbox.ng', 'zainab.ali@postbox.ng'];

const realOne = (why: string): Truth => ({ phishing: false, signs: [], why });
const fake = (signs: Truth['signs'], why: string): Truth => ({ phishing: true, signs, why });

// ---------------------------------------------------------------- everyday mail

export const testOnThursday: Seed = {
  from: p.bello, to: prefects, subject: 'Mathematics test on Thursday',
  attachments: [{ name: 'Test topics.pdf', kb: 84, doc: 'topics' }],
  body: 'Good afternoon,\n\nThere will be a short test on quadratic equations on Thursday, in the second period. The topics are in the attached file. Please tell your classes.\n\nBring your mathematical sets.\n\nMr Bello',
  truth: realOne('It comes from t.bello@unitycollege.sch.ng, the school\'s own domain, about something you expect. The attachment is a PDF, and nothing is asked of you.'),
};
export const debitAlert: Seed = {
  from: p.bank, subject: 'Debit alert: NGN 2,500.00',
  body: 'Dear Ada Obi,\n\nA debit has been made on your account ****4417.\nAmount: NGN 2,500.00\nDescription: POS purchase, Bodija Market, Ibadan\nBalance: NGN 18,340.50\n\nIf you did not make this payment, call the number on the back of your card. Crestline Bank will never ask for your PIN, password or OTP by email, text or phone.',
  truth: realOne('It comes from alerts@crestlinebank.com, the bank\'s own domain. It has no link, asks for nothing, and sends you to the number on your own card.'),
};
export const notesPlease: Seed = {
  from: p.halima, subject: 'Notes for Monday?',
  body: 'Hi Ada,\n\nI missed biology today because of the clinic. Could you send me your notes when you can?\n\nThanks!\nHalima',
  truth: realOne('It comes from your classmate\'s own address and asks for nothing but notes.'),
};

// ---------------------------------------------------------------- learn: phishing

export const fakeRestricted: Seed = {
  from: { name: 'Crestline Bank', address: 'crestlinebank.alerts@postbox.ng' }, subject: 'Your account has been restricted',
  body: 'Dear Customer,\n\nWe noticed unusual sign-in activity on your account. For your safety, access has been restricted.\n\nTo restore access, confirm your account details within 24 hours. Accounts not confirmed will be closed.\n\n[Confirm my account](http://crestline-secure-login.net/confirm)\n\nCrestline Bank Security Team',
  truth: fake(['sender', 'urgency', 'link'], 'The name says Crestline Bank, but the address is a free postbox.ng one: a bank writes from its own domain, crestlinebank.com. It also threatens to close the account within 24 hours, and its link goes to crestline-secure-login.net.'),
};
export const dataPlan: Seed = {
  from: p.telco, subject: 'Your data plan renews on 1 December',
  body: 'Hello Ada,\n\nYour 10 GB monthly plan renews on 1 December for NGN 3,500. To change or stop it, dial *345# or visit [https://lumenmobile.ng/plans](https://lumenmobile.ng/plans).\n\nLumen Mobile Customer Care',
  truth: realOne('It comes from lumenmobile.ng, the company\'s own domain; its link goes exactly where its text says; nothing is asked of you.'),
};
export const fakeExamQuestions: Seed = {
  from: { name: 'Mr Tunde Bello', address: 't.bello@unitycolege.sch.ng' }, subject: 'SS2 exam questions (do not share)',
  body: 'Hello,\n\nI have put the questions for next week\'s mathematics examination on the school portal, for prefects only. Open them here:\n\n[https://portal.unitycollege.sch.ng/exam-questions](http://unitycollege-portal.com/signin)\n\nSign in with your school email password to see them.\n\nMr Bello',
  truth: fake(['sender', 'link', 'asks', 'prize'], 'The address is unitycolege.sch.ng, with one l: not the school\'s unitycollege.sch.ng. The link\'s text shows the school portal, but it really goes to unitycollege-portal.com, a page made to take your password. And no teacher sends examination questions before the examination.'),
};
export const fakePrize: Seed = {
  from: { name: 'Lumen Mobile Rewards', address: 'promo@lumen-mobiie.com' }, subject: 'Congratulations! You have won NGN 500,000',
  body: 'Dear Lucky Subscriber,\n\nYour number was picked in the Lumen Mobile 10th anniversary draw. You have won NGN 500,000 and a new smartphone.\n\nTo receive your prize, reply to this email with your full name, bank name, account number and ATM card PIN, so that we can pay you.\n\nLumen Mobile Promotions',
  truth: fake(['sender', 'prize', 'asks'], 'You entered no draw: a prize from nowhere is the bait. To "pay" you it asks for your card PIN, which no one needs in order to send you money. And the address is lumen-mobiie.com, not lumenmobile.ng.'),
};
export const fakeParcel: Seed = {
  from: { name: 'QuickShip Couriers', address: 'delivery@quickship-ng.com' }, subject: 'Parcel waiting: delivery failed',
  attachments: [{ name: 'Delivery_form.pdf.exe', kb: 412, doc: 'malware-parcel' }],
  body: 'Hello,\n\nWe tried to deliver your parcel today, but no one was at the address.\n\nThe delivery form is attached. Open it to choose a new delivery day.\n\nQuickShip Couriers',
  truth: fake(['attachment'], 'The attachment ends in .exe: it is a program, named to look like a PDF, and opening it would run it on your computer. Nothing else gives this one away, which is why the end of a file\'s name must always be read.'),
};

// ---------------------------------------------------------------- practice inbox

export const fakeBvn: Seed = {
  from: { name: 'Crestline Bank', address: 'security@crestline-bank-secure.com' }, subject: 'Mandatory BVN update',
  body: 'Dear Valued Customer,\n\nUnder new CBN rules every account must be linked to an updated BVN. Accounts not updated by midnight today will be frozen.\n\nUpdate now at [https://crestlinebank.com/bvn](http://crestline-bank-secure.com/bvn-update) with your BVN, card number and PIN.\n\nThank you for banking with us.',
  truth: fake(['sender', 'link', 'urgency', 'asks'], 'The address is crestline-bank-secure.com, a lookalike: the bank\'s is crestlinebank.com. The link says crestlinebank.com but goes to crestline-bank-secure.com. It threatens to freeze the account by midnight, and asks for your BVN, card number and PIN, which a bank never asks for by email.'),
};
export const fakePrincipal: Seed = {
  from: { name: 'Dr Grace Okon', address: 'drgraceokon.principal@postbox.ng' }, subject: 'Are you in school?',
  body: 'Ada,\n\nI am in a meeting and cannot make calls. I need you to do something for me quickly and quietly.\n\nBuy four NGN 1,000 airtime vouchers and send me the PINs by reply. I will pay you back tomorrow in school.\n\nDr Okon\nSent from my phone',
  truth: fake(['sender', 'urgency', 'asks'], 'The Principal writes from principal@unitycollege.sch.ng; this is a free postbox.ng address with her name on it. It presses you to act quickly and quietly, and asks for voucher PINs, which are money.'),
};
export const fakeResult: Seed = {
  from: { name: 'WAEC Results Office', address: 'results@waec-resultchecker.com' }, subject: 'Your WASSCE result has been withheld',
  body: 'Dear Candidate,\n\nYour result has been withheld because of a mismatch in your registration details.\n\nTo release it, pay a correction fee of NGN 5,000 and reply with your examination number, scratch card PIN and serial number within 48 hours. After that, the result will be cancelled.\n\nWAEC Results Office',
  truth: fake(['sender', 'urgency', 'asks'], 'waec-resultchecker.com is not the examination body\'s own domain: anyone can register a name like it. It threatens to cancel the result in 48 hours, and asks for a fee and your scratch card\'s PIN. A result is checked by typing the examination body\'s address yourself.'),
};
export const fees: Seed = {
  from: p.office, to: ['students@unitycollege.sch.ng'], subject: 'Second-term school fees',
  body: 'Dear Parents and Students,\n\nSecond-term fees are due by 12 January. Pay only at the school bursary, or into the school account printed on the fee schedule sent home with your child. The school will never ask for payment into any other account.\n\nUnity College Office',
  truth: realOne('It comes from office@unitycollege.sch.ng, the school\'s own domain. It speaks of money, but sends you to the bursary and the printed schedule, not to a link or a new account.'),
};
export const sportsMoved: Seed = {
  from: p.principal, to: ['students@unitycollege.sch.ng'], subject: 'URGENT: inter-house sports moved to Friday',
  body: 'Dear Students,\n\nBecause of the rain forecast for Saturday, the inter-house sports will now hold on Friday, 14 November, from 8.00 a.m. Lessons on Friday are cancelled.\n\nCome in your house colours.\n\nDr Grace Okon\nPrincipal',
  truth: realOne('It is marked urgent, but hurry alone does not make a message phishing: it comes from principal@unitycollege.sch.ng, has no link, and asks for nothing but house colours.'),
};
export const photos: Seed = {
  from: p.chioma, subject: 'Photos from the excursion',
  attachments: [{ name: 'Museum trip.jpg', kb: 3_120, doc: 'museum-photo' }],
  body: 'Hi Ada,\n\nHere is the best picture from Saturday\'s trip to the museum. You look so serious in it!\n\nChioma',
  truth: realOne('It comes from your friend\'s own address, about a trip you went on, with a picture (.jpg), not a program.'),
};

// ---------------------------------------------------------------- the mastery check's pools
// None of these is seen before the check. Four of each are drawn.

export const checkPhishing: readonly Seed[] = [
  {
    from: { name: 'Crestline Bank', address: 'alerts@crestIinebank.com' }, subject: 'ATM card blocked',
    body: 'Dear Customer,\n\nYour ATM card has been blocked for your protection after three wrong PIN attempts.\n\nTo unblock it today, reply with your card number, its expiry date, the three digits on the back, and your PIN.\n\nCrestline Bank Card Services',
    truth: fake(['sender', 'asks', 'urgency'], 'Look closely: crestIinebank.com has a capital I in place of the l. And it asks for your card number, the three digits on the back and your PIN, which together let anyone spend your money.'),
  },
  {
    from: { name: 'JAMB Admissions', address: 'admissions.jamb@postbox.ng' }, subject: 'Your admission is ready: accept now',
    body: 'Congratulations!\n\nYou have been offered admission. To accept it, pay the acceptance fee of NGN 3,500 through the link below before the portal closes tonight.\n\n[Accept my admission](http://jamb-caps-accept.com/pay)\n\nJAMB Admissions Unit',
    truth: fake(['sender', 'link', 'urgency', 'asks', 'prize'], 'An examination body does not write from a free postbox.ng address. The link goes to jamb-caps-accept.com, it must be done "tonight", and it asks for a fee. Admission is checked by typing the examination body\'s own address yourself.'),
  },
  {
    from: { name: 'Federal Scholarship Board', address: 'awards@nigeria-scholarships.org' }, subject: 'You have been selected for a NGN 250,000 scholarship',
    attachments: [{ name: 'Scholarship_form.zip', kb: 640, doc: 'malware-scholarship' }],
    body: 'Dear Student,\n\nYou are one of 50 students selected for a NGN 250,000 scholarship this year. You do not need to apply.\n\nOpen the attached form, fill it in, and return it with a processing fee of NGN 2,000.\n\nScholarship Board',
    truth: fake(['prize', 'attachment', 'asks', 'sender'], 'A scholarship you never applied for is the bait. The "form" is a .zip, which can hide a program; there is a fee to pay first; and a federal body writes from a .gov.ng address, not nigeria-scholarships.org.'),
  },
  {
    from: { name: 'Lumen Mobile', address: 'support@lumenmobile-ng.com' }, subject: 'Your SIM will be disconnected',
    body: 'Dear Subscriber,\n\nYour SIM has not been linked to your NIN and will be disconnected in 24 hours.\n\nTo keep your line, link it here: [https://lumenmobile.ng/nin](http://lumenmobile-ng.com/nin-link) and enter the OTP we send you.\n\nLumen Mobile',
    truth: fake(['sender', 'link', 'urgency', 'asks'], 'Lumen Mobile\'s domain is lumenmobile.ng; this is lumenmobile-ng.com, and the link that says lumenmobile.ng goes there too. It threatens to cut your line in 24 hours and asks for the OTP: the one-time code that proves it is you.'),
  },
  {
    from: { name: 'Postbox Mail Team', address: 'no-reply@postbox-mail-support.com' }, subject: 'Your mailbox is full',
    body: 'Your mailbox has reached its limit. New messages to you will be returned to their senders.\n\nSign in below to keep receiving messages.\n\n[Keep my mailbox](http://postbox-mail-support.com/login)\n\nPostbox Mail',
    truth: fake(['sender', 'link', 'urgency', 'asks'], 'Your mail service writes from postbox.ng, not postbox-mail-support.com, and the link goes to that lookalike, where "signing in" hands over your password. The threat of lost mail is to hurry you.'),
  },
  {
    from: { name: 'Accounts Department', address: 'accounts@brightway-supplies.com' }, subject: 'Invoice 20931',
    attachments: [{ name: 'Invoice_20931.zip', kb: 288, doc: 'malware-invoice' }],
    body: 'Good day,\n\nPlease find attached the invoice for your recent order.\n\nRegards,\nAccounts Department',
    truth: fake(['attachment'], 'You ordered nothing from this company, and the "invoice" is a .zip, a packed file that can hide a program. A real invoice comes as a PDF from someone you deal with.'),
  },
  {
    from: p.emeka, subject: 'Please help me',
    body: 'Ada, please I need help urgently. I travelled to Abuja and lost my bag with my phone and money.\n\nPlease send NGN 15,000 today to this account: 0123456789, Pinewood Bank, Samuel Ojo. I will pay you back on Monday.\n\nDon\'t call, my phone is gone.',
    truth: fake(['urgency', 'asks'], 'The address is Emeka\'s own, so it is his account that has been taken over: the sender sign is not there. The hurry, the money into a stranger\'s account and the reason not to call give it away. Check another way: ask someone who can reach him.'),
  },
];

export const checkReal: readonly Seed[] = [
  {
    from: p.bank, subject: 'Your October e-statement',
    body: 'Dear Ada Obi,\n\nYour statement for October is ready. Sign in to the Crestline app, or at [https://crestlinebank.com](https://crestlinebank.com), to see it.\n\nWe will never ask you for your PIN, password or OTP.\n\nCrestline Bank',
    truth: realOne('It comes from crestlinebank.com, the bank\'s own domain; its link goes to crestlinebank.com, as it says; it asks for nothing. Even so, typing the bank\'s address yourself is the safest way in.'),
  },
  {
    from: p.vp, to: prefects, subject: 'Second continuous assessment',
    body: 'Dear class captains,\n\nPlease remind your classes that the second continuous assessment begins on Monday. The timetable is on the notice board.\n\nMr M. Danjuma\nVice Principal (Academics)',
    truth: realOne('It comes from the school\'s own domain, about school work, and asks for nothing.'),
  },
  {
    from: p.library, subject: 'Library book due on Friday',
    body: 'Dear Ada,\n\nThe book "Fundamentals of Data Processing" is due back on Friday. Please return it to the library to avoid a fine of NGN 50 a day.\n\nSchool Library',
    truth: realOne('A fine for a late book is a real rule, not a threat to hurry you into anything: it comes from library@unitycollege.sch.ng, has no link, and asks only for the book.'),
  },
  {
    from: p.telco, subject: 'Receipt: NGN 1,000 airtime',
    body: 'You bought NGN 1,000 airtime for 0803 *** 4417 on 9 November at 18:20.\nReference: LM-55821\n\nLumen Mobile',
    truth: realOne('It comes from lumenmobile.ng, matches something you did, and asks for nothing.'),
  },
  {
    from: p.mum, subject: 'Bring the blue bag home',
    body: 'Ada, please remember to bring your blue bag home on Friday. Your aunty is visiting on Saturday.\n\nMummy',
    truth: realOne('It comes from your mother\'s own address and asks for nothing out of the ordinary.'),
  },
  {
    from: p.tunde, subject: 'Football on Saturday?',
    body: 'Ada,\n\nWe are playing at the school field on Saturday at 4. Tell your brother to come.\n\nTunde',
    truth: realOne('It comes from your classmate\'s own address and asks for nothing.'),
  },
];
