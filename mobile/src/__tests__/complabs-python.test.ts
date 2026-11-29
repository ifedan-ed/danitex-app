// Ported from web/src/complabs/python/python.test.ts (the same cases against the app's copy of the logic).
import { execFileSync } from 'node:child_process';
import { jobOf, printed, sameLine, sameValue, type CodeRun, type CodeTask, type CodeTest, type Job } from '@/features/labs/computer/code/marking';
import { judge, lessons, mastery, plain, practice } from '@/features/labs/computer/python/python';
import { RUNNER } from '@/features/labs/computer/python/runner';

// The lab's own runner, on this machine's Python: what Pyodide runs in the browser.
function run(job: Job): CodeRun | 'timeout' {
  const driver = `${RUNNER}\nimport sys, json\njob = json.loads(sys.stdin.read())\nprint(__danitex_run(job["code"], job["stdin"], job["calls"]))\n`;
  try {
    return JSON.parse(execFileSync('python3', ['-I', '-c', driver], { input: JSON.stringify(job), encoding: 'utf8', timeout: 5000 })) as CodeRun;
  } catch (e) {
    if ((e as { code?: string }).code === 'ETIMEDOUT' || (e as { signal?: string }).signal === 'SIGTERM') return 'timeout';
    throw e;
  }
}
const check = (task: CodeTask, code: string) => task.tests.map((t) => judge(t, run(jobOf(code, t))));
const io = (stdin: string, ...lines: string[]): CodeTest => ({ says: 'a test', stdin, lines });
const by = (id: string) => [...lessons.map((l) => l.task), ...practice, ...mastery].find((t) => t.id === id)!;

describe('comparing what a program prints', () => {
  it('drops the empty lines at the end and the spaces at the ends of lines', () => {
    expect(printed('a  \n\nb\n\n\n')).toEqual(['a', '', 'b']);
    expect(printed('')).toEqual([]);
  });

  it('takes 3 and 3.0 as the same number, and words as they are', () => {
    expect(sameLine('65.0', '65')).toBe(true);
    expect(sameLine('7 x 3 = 21', '7  x 3 =  21')).toBe(true);
    expect(sameLine('7 x 3 = 21', '7 x 3 = 22')).toBe(false);
    expect(sameLine('Pass', 'pass')).toBe(false);
    expect(sameLine('3.5000001', '3.5')).toBe(true);
    expect(sameLine('7x3=21', '7 x 3 = 21')).toBe(false);
    expect(sameValue(1.5, 1.5000000001)).toBe(true);
    expect(sameValue([1, 2], [1, 2])).toBe(true);
    expect(sameValue('A', 'B')).toBe(false);
    expect(sameValue(null, 0)).toBe(false);
  });
});

describe('running a program', () => {
  it('prints, reads its input line by line, and shows the prompt and what was typed as a terminal does', () => {
    const r = run({ code: 'name = input("Name? ")\nprint("Hello,", name)\n', stdin: 'Ada', calls: [] }) as CodeRun;
    expect(r.error).toBeNull();
    expect(r.stdout).toBe('Name? Ada\nHello, Ada\n');
  });

  it('reports an error with its line, in plain words beside Python’s', () => {
    const syntax = run({ code: 'x = 1\nif x > 0\n    print(x)\n', stdin: '', calls: [] }) as CodeRun;
    expect(syntax.error).toMatchObject({ type: 'SyntaxError', line: 2 });
    expect(plain(syntax.error!)).toMatch(/could not read the program.* on line 2\. Python says: SyntaxError/);
    const name = run({ code: 'total = 5\nprint(totl)\n', stdin: '', calls: [] }) as CodeRun;
    expect(name.error).toMatchObject({ type: 'NameError', line: 2 });
    const text = run({ code: 'a = input()\nprint(a + 1)\n', stdin: '4', calls: [] }) as CodeRun;
    expect(plain(text.error!)).toMatch(/int\(\) or float\(\).* on line 2/);
    const more = run({ code: 'a = input()\nb = input()\n', stdin: '4', calls: [] }) as CodeRun;
    expect(plain(more.error!)).toMatch(/asked for more input than it was given/);
    expect(more.stdout).toBe('4\n');
  });

  it('calls a function in the program and gives its value', () => {
    const r = run({ code: 'def double(x):\n    return x * 2\n', stdin: '', calls: ['double(4)', 'double("ab")', 'nothing(1)'] }) as CodeRun;
    expect(r.results).toEqual([{ ok: true, value: 8 }, { ok: true, value: 'abab' }, { ok: false, error: expect.objectContaining({ type: 'NameError' }) }]);
  });

  it('stops a program that floods the screen, and one that never ends is timed out', () => {
    const flood = run({ code: 'while True:\n    print("x" * 100)\n', stdin: '', calls: [] }) as CodeRun;
    expect(flood.error).toMatchObject({ type: 'RuntimeError' });
    expect(judge(io('', '1'), 'timeout').why).toMatch(/did not finish/);
  });
});

describe('judging a test', () => {
  const t = io('5', '15');
  it('looks at the last lines printed, so prompts do not matter', () => {
    expect(judge(t, run({ code: 'n = int(input("n: "))\nprint("working")\nprint(15)\n', stdin: '5', calls: [] })).passed).toBe(true);
    const wrong = judge(t, run({ code: 'print(14)', stdin: '5', calls: [] }));
    expect(wrong).toMatchObject({ passed: false, why: 'It should end by printing "15"; it printed "14".' });
    expect(judge(t, run({ code: 'x = 1', stdin: '5', calls: [] })).why).toMatch(/it printed nothing/);
  });

  it('says where a long output first goes wrong, not all of it', () => {
    const table = by('times-table');
    const short = check(table, 'n = int(input())\nfor i in range(1, 12):\n    print(n, "x", i, "=", n * i)\n')[0]!;
    expect(short.why).toBe('It should end by printing 12 lines, from "7 x 1 = 7" to "7 x 12 = 84"; it printed only 11 lines, the last of them "7 x 11 = 77".');
    const form = check(table, 'n = int(input())\nfor i in range(1, 13):\n    print(n, "times", i, "is", n * i)\n')[0]!;
    expect(form.why).toBe('It should end by printing 12 lines, from "7 x 1 = 7" to "7 x 12 = 84". Of its last 12 lines, line 1 should be "7 x 1 = 7"; it is "7 times 1 is 7".');
  });

  it('tells print from return', () => {
    const call: CodeTest = { says: 's', call: 'f(2)', want: 4 };
    const r = judge(call, run({ code: 'def f(x):\n    print(x * 2)\n', stdin: '', calls: ['f(2)'] }));
    expect(r.passed).toBe(false);
    expect(r.why).toMatch(/gave None \(nothing\); it should give 4\..*print is not return/);
    expect(judge(call, run({ code: 'def f(x):\n    return x * 2\n', stdin: '', calls: ['f(2)'] })).passed).toBe(true);
    expect(judge(call, run({ code: 'def f(x):\n    return x / 0\n', stdin: '', calls: ['f(2)'] })).why).toMatch(/divided by zero/);
  });
});

describe('the Python tasks', () => {
  const all: CodeTask[] = [...lessons.map((l) => l.task), ...practice, ...mastery];

  it('have different ids, and tests that say what they test', () => {
    expect(new Set(all.map((t) => t.id)).size).toBe(all.length);
    for (const t of all) {
      expect(t.tests.length).toBeGreaterThan(0);
      expect(new Set(t.tests.map((x) => x.says)).size).toBe(t.tests.length);
    }
    expect(mastery.every((t) => t.starter === '' && t.how.length === 0)).toBe(true);
  });

  it.each(all.map((t) => [t.id, t] as const))('%s: its solution passes every test, and what it starts with does not', (_, task) => {
    expect(check(task, task.solution).filter((r) => !r.passed)).toEqual([]);
    expect(check(task, task.starter).every((r) => r.passed)).toBe(false);
  });

  it.each(lessons.map((l) => [l.id, l] as const))('lesson %s: its example runs without an error', (_, lesson) => {
    const r = run({ code: lesson.example, stdin: lesson.exampleInput ?? '', calls: [] }) as CodeRun;
    expect(r.error).toBeNull();
    expect(r.stdout.length).toBeGreaterThan(0);
  });

  it('are not passed by printing one test’s answer', () => {
    expect(check(by('sum-to-n'), 'print(15)').filter((r) => r.passed)).toHaveLength(1);
    expect(check(by('grade'), 'print("A")').filter((r) => r.passed)).toHaveLength(2);
  });

  it('catch the usual mistakes: a range one short, a largest begun at 0, a band’s edge', () => {
    expect(check(by('sum-to-n'), 'n = int(input())\ntotal = 0\nfor i in range(1, n):\n    total = total + i\nprint(total)\n').some((r) => r.passed)).toBe(false);
    const fromZero = 'n = int(input())\nlargest = 0\nfor i in range(n):\n    x = int(input())\n    if x > largest:\n        largest = x\nprint(largest)\n';
    expect(check(by('largest'), fromZero).filter((r) => !r.passed).map((r) => r.says)).toEqual(['With 4 numbers -5, -2, -9, -3 it prints -2']);
    const edge = 'def grade(score):\n    if score > 70:\n        return "A"\n    elif score > 60:\n        return "B"\n    elif score > 50:\n        return "C"\n    elif score > 40:\n        return "D"\n    return "F"\n';
    expect(check(by('check-grade'), edge).filter((r) => !r.passed).map((r) => r.says)).toEqual(['grade(70) gives "A"', 'grade(60) gives "B"']);
    expect(check(by('check-evens'), 'n = int(input())\nprint(sum(range(0, n + 1, 2)))').every((r) => r.passed)).toBe(true);
  });
});
