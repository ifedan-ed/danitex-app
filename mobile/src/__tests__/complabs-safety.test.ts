// Ported from web/src/complabs/safety/safety.test.ts (the same cases against the app's copy of the logic).
import { checkTask, type LabTask } from '@/features/labs/computer/task';
import { checkSet, SITUATIONS } from '@/features/labs/computer/safety/check';
import { solvePc, solveStation } from '@/features/labs/computer/safety/solutions';
import { elbowAngle, faults, guided, mastery, practice, rules, set } from '@/features/labs/computer/safety/desk';
import { isRight, round, rightReason, situations, type Situation } from '@/features/labs/computer/safety/ethics';
import {
  act, active, backup, fileOf, kinds, LATEST_DEFS, malwareQuestions, malwares, open, pay, pcConds, pcGuided, pcMastery, pcPractice, plug, scan, update,
} from '@/features/labs/computer/safety/malware';
import { isWeak, judge, people, policyConds, pwGuided, pwMastery, pwPractice, strongPolicy, timeSaid, turnOn, type PwState } from '@/features/labs/computer/safety/password';
import { goodRoom, roomFaults, roomGuided, roomMastery, roomPractice, roomRules, type Room } from '@/features/labs/computer/safety/room';

const done = <S>(t: LabTask<S>, s: S) => checkTask(t, s).done;
const notDoneAtStart = <S>(tasks: readonly LabTask<S>[]) => {
  for (const t of tasks) expect(done(t, t.start())).toBe(false);
};

describe('the workstation', () => {
  it('works out the elbow from the body and the desk: 90° when the keys are level with the elbow', () => {
    const s = solveStation(mastery[0]!.start());
    expect(elbowAngle({ ...s, desk: { ...s.desk, seat: 75 - s.person.elbow - 3 + 3 } })).toBe(90);
    expect(elbowAngle(set(s, 'seat', 40))).toBeLessThan(85);
  });

  it('every task is not done at the start, and is done when the workstation is set right', () => {
    for (const list of [guided, practice, mastery]) {
      notDoneAtStart(list);
      for (const t of list) expect(done(t, solveStation(t.start()))).toBe(true);
    }
  });

  it('names an injury for every setting that is wrong, and none when all is right', () => {
    const t = practice[0]!;
    const all = faults(t.start());
    expect(all.map((f) => f.id).sort()).toEqual(rules.map((r) => r.id).sort());
    for (const f of all) expect(f.injury).toMatch(/RSI|strain|pain|blood|carpal/i);
    expect(faults(solveStation(t.start()))).toEqual([]);
  });

  it('needs a footrest for Ada: the seat that suits her elbows leaves her feet hanging', () => {
    const s = guided[1]!.start();
    expect(rules.find((r) => r.id === 'elbows')!.met(s)).toBe(true);
    expect(faults(s).map((f) => f.id)).toEqual(['feet']);
    expect(faults(set(s, 'footrest', 10))).toEqual([]);
  });

  it('near misses fail: a seat a centimetre out, a screen two centimetres above the eyes, the screen at 76 cm, the window behind with no blinds', () => {
    for (const t of mastery) {
      const good = solveStation(t.start());
      expect(done(t, good)).toBe(true);
      const low = set(good, 'seat', good.desk.seat - 1);
      expect(done(t, low)).toBe(false);
      const eye = good.desk.seat + good.person.eye;
      expect(done(t, set(good, 'screenTop', eye + 2 - good.deskHeight))).toBe(false);
      expect(done(t, set(good, 'distance', 76))).toBe(false);
      expect(done(t, set(good, 'window', 'behind-you'))).toBe(false);
      expect(done(t, set(set(good, 'window', 'behind-you'), 'blinds', true))).toBe(true);
      expect(done(t, set(good, 'breaks', 120))).toBe(false);
    }
  });

  it('keeps every setting within what the furniture can do', () => {
    const s = guided[0]!.start();
    expect(set(s, 'seat', 99).desk.seat).toBe(62);
    expect(set(s, 'distance', 0).desk.distance).toBe(30);
  });
});

describe('the computer room', () => {
  it('every task is not done at the start and is done by the room set right', () => {
    for (const list of [roomGuided, roomPractice, roomMastery]) {
      notDoneAtStart(list);
      for (const t of list) expect(done(t, { ...goodRoom })).toBe(true);
    }
  });

  it('each thing wrong on its own fails, with its reason', () => {
    const wrong: Partial<Room>[] = [{ power: 'ups' }, { power: 'stabiliser' }, { power: 'wall' }, { chained: true }, { cooling: 'fan-open' }, { covers: false }, { food: true }, { extinguisher: 'water' }, { extinguisher: 'foam' }, { trunking: false }, { blinds: false }];
    for (const w of wrong) {
      const r = { ...goodRoom, ...w };
      expect(done(roomPractice[0]!, r)).toBe(false);
      const f = roomFaults(r);
      expect(f).toHaveLength(1);
      expect(f[0]!.why.length).toBeGreaterThan(30);
    }
    expect(roomFaults({ ...goodRoom, extinguisher: 'water' })[0]!.why).toMatch(/conducts electricity/);
    expect(roomRules).toHaveLength(8);
  });
});

describe('viruses and malware', () => {
  it('every task is not done at the start and is done by a careful clean-up', () => {
    for (const list of [pcPractice, pcMastery]) {
      notDoneAtStart(list);
      for (const t of list) expect(checkTask(t, solvePc(t.start())).conditions.filter((c) => !c.met)).toEqual([]);
    }
    notDoneAtStart(pcGuided);
  });

  it('a scan with old definitions misses the newer malware; after updating it is found', () => {
    const t = pcGuided[1]!;
    let pc = scan(t.start(), 'computer');
    expect(pc.scans[0]!.found.map((f) => f.malware)).toEqual(['kofi', 'kofi']);
    expect(done(t, pc)).toBe(false);
    pc = scan(update(pc), 'computer');
    expect(pc.scans[1]!.found.map((f) => f.malware).sort()).toEqual(['kofi', 'kofi', 'usbcopy']);
    expect(done(t, pc)).toBe(true);
  });

  it('refuses to clean a worm, and a file of yours deleted is not kept', () => {
    const t = pcGuided[2]!;
    let pc = scan(t.start(), 'computer');
    pc = act(pc, 'system/usbcopy.exe', 'clean');
    expect(pc.said).toMatch(/the whole file is the malware/);
    expect(active(fileOf(pc, 'system/usbcopy.exe')!)).toBe(true);
    // Deleting everything found removes the threats but loses Ada's files: a near miss.
    for (const f of pc.scans[0]!.found) pc = act(pc, f.file, 'delete');
    expect(pcConds.cleanComputer.met(pc)).toBe(true);
    expect(pcConds.kept.met(pc)).toBe(false);
    expect(done(t, pc)).toBe(false);
  });

  it('opening a file on the flash drive before scanning infects the computer', () => {
    let pc = plug(pcGuided[0]!.start(), 'flash', true);
    pc = open(pc, 'flash/Holiday photos.exe');
    expect(pcConds.cleanComputer.met(pc)).toBe(false);
    expect(pc.said).toBe('Nothing seemed to happen.');
  });

  it('a virus spreads into programs when its host is run', () => {
    const pc = open(pcMastery[0]!.start(), 'programs/Typing tutor.exe');
    expect(pc.files.filter((f) => f.malware === 'kofi').map((f) => f.name).sort()).toEqual(['Calculator.exe', 'Paint.exe', 'Typing tutor.exe']);
  });

  it('a backup left plugged in is locked with everything else, and so is one plugged in while the ransomware runs', () => {
    // Backed up but left plugged in, then the attachment opened.
    let pc = backup(plug(pcGuided[3]!.start(), 'backup', true));
    expect(pcConds.backedUp.met(pc)).toBe(true);
    pc = open({ ...pc, files: [...pc.files, { id: 'downloads/Invoice.pdf.exe', name: 'Invoice.pdf.exe', place: 'downloads', own: false, malware: 'lockfile', state: 'ok' }] }, 'downloads/Invoice.pdf.exe');
    expect(pc.files.filter((f) => f.place === 'backup').every((f) => f.encrypted)).toBe(true);
    // Recovery in the wrong order: the backup plugged in before the ransomware is removed.
    const t = pcMastery[1]!;
    let wrong = plug(t.start(), 'backup', true);
    expect(wrong.said).toMatch(/locked its files too/);
    wrong = solvePc(wrong);
    expect(pcConds.readable.met(wrong)).toBe(false);
    expect(done(t, wrong)).toBe(false);
    // And paying is never right, even with everything else done.
    expect(done(t, pay(solvePc(t.start())))).toBe(false);
    expect(done(t, solvePc(t.start()))).toBe(true);
  });

  it('the guided moves are done as their "how" says', () => {
    let pc = pcGuided[0]!.start();
    pc = scan(plug(pc, 'flash', true), 'flash');
    pc = act(pc, 'flash/Holiday photos.exe', 'quarantine');
    expect(done(pcGuided[0]!, pc)).toBe(true);
    let b = backup(plug(pcGuided[3]!.start(), 'backup', true));
    expect(done(pcGuided[3]!, b)).toBe(false);
    b = plug(b, 'backup', false);
    expect(done(pcGuided[3]!, b)).toBe(true);
    expect(done(pcGuided[4]!, solvePc(pcGuided[4]!.start()))).toBe(true);
  });

  it('names every kind, and the questions have their right answer among the options', () => {
    expect(kinds.map((k) => k.kind)).toEqual(['virus', 'worm', 'trojan', 'ransomware', 'spyware']);
    for (const q of malwareQuestions) expect(q.options).toContain(q.right);
    expect(malwares.every((m) => m.added <= LATEST_DEFS)).toBe(true);
  });
});

describe('passwords', () => {
  const ada = people.ada!;

  it('works the search space out honestly: random characters against the pieces an attacker tries first', () => {
    const r = judge('k7#Vq2!mZp9w');
    expect(r.pool).toBe(95);
    expect(r.guesses).toBeCloseTo(12 * Math.log10(95), 6);
    expect(r.verdict).toBe('Strong');
    // Eight small letters: 26⁸ ≈ 2.1 × 10¹¹, about 10 seconds at 10¹⁰ a second, on average half.
    const e = judge('xkqmvzpw');
    expect(e.guesses).toBeCloseTo(8 * Math.log10(26), 6);
    expect(timeSaid(e.seconds)).toBe('about 10 seconds');
    // Long is not strong when it is made of Ada.
    const a = judge('Bingo@Obi2009', ada);
    expect(a.randomGuesses).toBeGreaterThan(25);
    expect(a.verdict).toBe('Very weak');
    expect(a.pieces.filter((p) => p.kind === 'personal').map((p) => p.text)).toEqual(['Bingo', 'Obi', '2009']);
  });

  it('sees through letters swapped for look-alikes, keyboard runs, repeats and reuse', () => {
    expect(judge('P@ssw0rd2024').pieces.map((p) => p.kind)).toEqual(['word', 'year']);
    expect(judge('qwerty123').verdict).toBe('Very weak');
    expect(judge('B1ng0!!!xyz', ada).problems.join(' ')).toMatch(/about you.*repeats|repeats.*about you/s);
    expect(judge('Tq9$e4Lw!8vR', ada, [{ site: 'email', password: 'Tq9$e4Lw!8vR' }]).verdict).toBe('Very weak');
  });

  it('says times in words', () => {
    expect(timeSaid(-2)).toBe('less than a second');
    expect(timeSaid(Math.log10(7200))).toBe('about 2 hours');
    expect(timeSaid(Math.log10(31_557_600 * 3e6))).toBe('about 3 million years');
  });

  it('every task is not done at the start and is done by a good answer; near misses fail', () => {
    const good = 'k7#Vq2!mZp9wRt4';
    for (const list of [pwGuided, pwPractice, pwMastery]) notDoneAtStart(list);
    for (const t of [...pwGuided.filter((x) => x.start().mode === 'make'), ...pwPractice.filter((x) => x.start().mode === 'make'), ...pwMastery]) {
      const s = t.start();
      expect(done(t, { ...s, typed: good })).toBe(true);
    }
    const m = pwMastery[0]!;
    const s = m.start();
    for (const near of ['k7#Vq2!mZp9', 'k7Vq2mZp9wRx', 'Lion#Vq2!mZp9w', 'xYz!k7#Vq2!mZp', 'aaa!k7#Vq2mZp9', s.used[0]!.password]) {
      expect(done(m, { ...s, typed: near })).toBe(false);
    }
  });

  it('spot the weak ones: the lists are judged as the lab teaches', () => {
    for (const t of [pwGuided[2]!, pwPractice[2]!]) {
      const s = t.start();
      const marks = Object.fromEntries(s.list.map((p) => [p, isWeak(p, s.who, s.used) ? 'weak' : 'strong'] as const));
      expect(done(t, { ...s, marks })).toBe(true);
      expect(Object.values(marks).filter((m) => m === 'strong').length).toBe(2);
      const flipped = { ...marks, [s.list[0]!]: marks[s.list[0]!] === 'weak' ? 'strong' as const : 'weak' as const };
      expect(done(t, { ...s, marks: flipped })).toBe(false);
    }
  });

  it('two-factor is on only with the right code', () => {
    const t = pwGuided[3]!;
    const s = t.start();
    expect(turnOn({ ...s.tfa, entered: s.tfa.code }).on).toBe(false);
    expect(turnOn({ ...s.tfa, method: 'app', entered: '000000' }).on).toBe(false);
    const on = turnOn({ ...s.tfa, method: 'app', entered: s.tfa.code });
    expect(done(t, { ...s, tfa: on } as PwState)).toBe(true);
  });

  it('the strong policy asks what is taught', () => {
    expect(policyConds(strongPolicy).map((c) => c.says)).toHaveLength(6);
  });
});

describe('data protection and ethics', () => {
  it('counts a judgement right only with its right reason', () => {
    const s = situations[0]!;
    expect(isRight(s, { verdict: s.verdict, reason: rightReason(s) })).toBe(true);
    expect(isRight(s, { verdict: s.verdict, reason: s.reasons[1] })).toBe(false);
    expect(isRight(s, { verdict: s.verdict === 'not' ? 'acceptable' : 'not', reason: rightReason(s) })).toBe(false);
    expect(isRight(s, undefined)).toBe(false);
  });

  it('every round has every topic, no situation twice, and differs with the seed', () => {
    const topics = (r: Situation[]) => new Set(r.map((s) => s.topic));
    for (let seed = 0; seed < 50; seed++) {
      const r = round(seed, SITUATIONS);
      expect(r).toHaveLength(SITUATIONS);
      expect(topics(r).size).toBe(5);
      expect(new Set(r).size).toBe(SITUATIONS);
    }
    expect(round(1, 6).map((s) => s.id)).not.toEqual(round(2, 6).map((s) => s.id));
  });
});

describe('the mastery check', () => {
  it('deals different work on each try', () => {
    for (let turn = 0; turn < 6; turn++) {
      const a = checkSet(5, turn);
      const b = checkSet(5, turn + 1);
      expect([a.station.id, a.room.id, a.pc.id, a.pw.id]).not.toEqual([b.station.id, b.room.id, b.pc.id, b.pw.id]);
      expect(a.station.id).not.toBe(b.station.id);
      expect(a.pc.id).not.toBe(b.pc.id);
    }
  });
});
