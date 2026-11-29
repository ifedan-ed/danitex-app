// Ported from web/src/complabs/inside/assembly.test.ts (the same cases against the app's copy of the logic).
import { allPlugged, complete, devices, fit, insideNames, parts, plug, ports, powerOn, questions, quiz, type Fitted, type PartId, type Plugged, type SlotId } from '@/features/labs/computer/inside/assembly';

const none: Fitted = new Set();
const build = (...ids: PartId[]): Fitted => ids.reduce<Fitted>((f, id) => {
  const r = fit(f, id, (parts.find((p) => p.id === id) as { slot: SlotId }).slot);
  if (!r.ok) throw new Error(r.why);
  return r.fitted;
}, none);
const why = (fitted: Fitted, id: PartId, slot: SlotId) => {
  const r = fit(fitted, id, slot);
  return r.ok ? 'fitted' : r.why;
};

describe('fitting the parts', () => {
  it('the listed order builds the whole computer', () => {
    const all = build(...parts.map((p) => p.id));
    expect(complete(all)).toBe(true);
    expect(complete(build('motherboard', 'cpu'))).toBe(false);
  });

  it('a part goes only where it fits, and says why not elsewhere', () => {
    const board = build('motherboard');
    expect(why(board, 'ram', 'expansion-slot')).toBe('A RAM module only fits a memory slot: the notch in its edge lines up with a key in that slot and nowhere else.');
    expect(why(board, 'cpu', 'ram-slot')).toBe('The processor only fits the CPU socket: its pins or pads match that socket and nothing else.');
    expect(why(none, 'psu', 'drive-bay')).toContain('its own bay at the back of the case');
    expect(why(board, 'ram', 'ram-slot')).toBe('fitted');
  });

  it('nothing plugs into a motherboard that is not there', () => {
    expect(why(none, 'cpu', 'cpu-socket')).toBe('The processor sits in a socket on the motherboard, so the motherboard goes in first.');
    expect(why(none, 'ram', 'ram-slot')).toBe('RAM plugs into a memory slot on the motherboard, so the motherboard goes in first.');
  });

  it('the heat sink waits for the processor, and the cables for both their ends', () => {
    expect(why(build('motherboard'), 'cooler', 'cpu-socket')).toBe('The heat sink sits on top of the processor, so the processor goes into its socket first.');
    expect(why(build('motherboard', 'cpu'), 'cooler', 'cpu-socket')).toBe('fitted');
    expect(why(build('motherboard'), 'power-cable', 'power-connector')).toBe('This cable comes from the power supply, so the power supply goes in first.');
    expect(why(build('psu'), 'power-cable', 'power-connector')).toBe('This cable plugs into the motherboard, so the motherboard goes in first.');
    expect(why(build('motherboard'), 'sata-cable', 'sata-port')).toBe('This cable joins the drive to the motherboard, so the drive goes into its bay first.');
  });

  it('a part is fitted once', () => {
    expect(why(build('psu'), 'psu', 'psu-bay')).toBe('Power supply unit (PSU) is already fitted.');
  });

  it('every dependency is an earlier part in the list, so the list is an order that works', () => {
    parts.forEach((p, i) => {
      for (const n of p.needs) expect(parts.findIndex((q) => q.id === n.part)).toBeLessThan(i);
    });
  });
});

describe('pressing the power button', () => {
  const all = parts.map((p) => p.id);
  const without = (...missing: PartId[]) => new Set(all.filter((id) => !missing.includes(id)));

  it('boots only when everything is fitted', () => {
    expect(powerOn(new Set(all))).toMatchObject({ works: true, title: 'It boots' });
    for (const id of all) expect(powerOn(without(id)).works).toBe(false);
  });

  it('fails as a real computer does for what is missing', () => {
    expect(powerOn(none).title).toBe('Nothing happens');
    expect(powerOn(without('power-cable')).says).toContain('not connected to the motherboard');
    expect(powerOn(without('cpu')).title).toBe('Fans spin, nothing else');
    expect(powerOn(without('cooler')).title).toBe('It starts, then switches itself off');
    expect(powerOn(without('ram')).title).toBe('Beeps and a blank screen');
    expect(powerOn(without('hdd', 'sata-cable')).title).toBe('POST passes, then "No boot device found"');
    expect(powerOn(without('sata-cable')).says).toContain('its data cable is not connected');
    // The fault met first is the one that shows: no power hides a missing drive.
    expect(powerOn(without('psu', 'power-cable', 'hdd', 'sata-cable')).title).toBe('Nothing happens');
  });
});

describe('plugging in the devices', () => {
  it('each device goes in a port its plug fits', () => {
    let plugged: Plugged = {};
    for (const d of devices) {
      const r = plug(plugged, d.id, d.ports[0] as never);
      expect(r.ok).toBe(true);
      if (r.ok) plugged = r.plugged;
    }
    expect(allPlugged(plugged)).toBe(true);
    expect(plugged).toMatchObject({ monitor: 'vga', keyboard: 'usb', mouse: 'usb', printer: 'usb', speakers: 'audio-out', network: 'ethernet', 'power-cord': 'power' });
  });

  it('says why a plug does not go in the wrong port', () => {
    expect(plug({}, 'speakers', 'mic')).toEqual({ ok: false, why: 'Speakers have a small round plug, colour-coded green: it goes in the Audio out (line out), not the Microphone in.' });
    expect(plug({}, 'monitor', 'usb')).toEqual({ ok: false, why: 'A monitor\'s cable ends in a VGA or an HDMI plug: it goes in the VGA port or the HDMI port, not the USB port.' });
    expect(plug({}, 'network', 'usb').ok).toBe(false);
  });

  it('a port takes one plug, except the four USB ports', () => {
    expect(plug({ monitor: 'vga' }, 'monitor', 'hdmi')).toEqual({ ok: true, plugged: { monitor: 'hdmi' } });
    expect(plug({ keyboard: 'usb', mouse: 'usb' }, 'printer', 'usb').ok).toBe(true);
    expect(allPlugged({ monitor: 'vga' })).toBe(false);
  });
});

describe('the questions', () => {
  it('ask for every part inside and the ports in everyday use, without giving the name away', () => {
    expect(questions.filter((q) => q.on === 'inside')).toHaveLength(insideNames.length);
    expect(questions.filter((q) => q.on === 'ports').map((q) => q.id)).toEqual(ports.map((p) => p.id).filter((id) => id !== 'ps2-mouse' && id !== 'line-in'));
    for (const q of questions) {
      expect(q.ask).toBeTruthy();
      expect(q.note).toBeTruthy();
    }
    expect(questions.find((q) => q.id === 'ram')?.ask).not.toMatch(/\bRAM\b|random/i);
    expect(questions.find((q) => q.id === 'cpu')?.ask).not.toMatch(/processor|CPU/i);
  });

  it('a round is shuffled by its seed, with no question twice', () => {
    const a = quiz(8, 3);
    expect(a).toHaveLength(8);
    expect(new Set(a.map((q) => q.id)).size).toBe(8);
    expect(a.map((q) => q.id)).toEqual(quiz(8, 3).map((q) => q.id));
    expect(a.map((q) => q.id)).not.toEqual(quiz(8, 4).map((q) => q.id));
    expect(quiz(8, 3, ['ram', 'usb']).map((q) => q.id).sort()).toEqual(['ram', 'usb']);
  });
});
