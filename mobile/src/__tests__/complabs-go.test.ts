// Ported from web/src/complabs/go/go.test.ts (the same cases against the
// app's copy of the logic), with one difference that matters: the programs
// are run by the Go worker of the phone's own page (code/page.ts), its
// text run as it is in a Node worker thread (scripts/go-page-worker.cjs),
// so what the web view runs is what is proved here.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Worker } from 'node:worker_threads';

import { jobOf, type CodeRun, type CodeTask, type CodeTest, type Job } from '@/features/labs/computer/code/marking';
import { goWasmURL, goWorker, runnerPage } from '@/features/labs/computer/code/page';
import { GO_VERSION, WASM_BYTES, WASM_FILE, WASM_SHA256, YAEGI_VERSION } from '@/features/labs/computer/go/build';
import { goValue, judge, lessons, mastery, plain, practice, prog } from '@/features/labs/computer/go/go';
import { WASM_EXEC } from '@/features/labs/computer/go/wasmExec';

const web = resolve(__dirname, '../../../web');
const wasmPath = resolve(web, 'public/golab', WASM_FILE);

// One worker thread holding Go, ended and made again when a program runs
// too long, as the page ends its worker (client.ts does the timing there).
let worker: Worker | null = null;
let next = 1;
function run(job: Job): Promise<CodeRun | 'timeout'> {
  worker ??= new Worker(resolve(__dirname, '../../scripts/go-page-worker.cjs'), { workerData: { wasm: wasmPath, source: goWorker(goWasmURL('https://app.danitex.org')) } });
  const w = worker;
  const id = next++;
  return new Promise((done, failed) => {
    const end = () => { clearTimeout(timer); w.off('message', reply); w.off('error', failed); };
    const timer = setTimeout(() => { end(); worker = null; void w.terminate(); done('timeout'); }, 5000);
    const reply = (m: { id: number; ok: boolean; run?: CodeRun; why?: string }) => {
      if (m.id !== id) return;
      end();
      if (m.ok) done(m.run as CodeRun); else failed(new Error(m.why));
    };
    w.on('message', reply);
    w.on('error', failed);
    w.postMessage({ id, job });
  });
}
afterAll(async () => { await worker?.terminate(); });
jest.setTimeout(60_000);

const check = async (task: CodeTask, code: string) => {
  const out = [];
  for (const t of task.tests) out.push(judge(t, t.forbids ? null : await run(jobOf(code, t)), code));
  return out;
};
const by = (id: string) => [...lessons.map((l) => l.task), ...practice, ...mastery].find((t) => t.id === id)!;
const main = (body: string, ...pkgs: string[]) => prog(`package main\n\nimport (\n${['fmt', ...pkgs].map((p) => `    "${p}"`).join('\n')}\n)\n\nfunc main() {\n${body}\n}\n`);
const ran = async (code: string, stdin = '', calls: string[] = []) => (await run({ code, stdin, calls })) as CodeRun;
const failedSays = async (task: CodeTask, code: string) => (await check(task, code)).filter((r) => !r.passed).map((r) => r.says);

describe('the app\'s copy of the build', () => {
  it('is the website\'s: build.ts and wasm_exec.js in step (npm run gen:golab)', () => {
    const theirs = readFileSync(resolve(web, 'src/complabs/go/build.ts'), 'utf8');
    for (const value of [GO_VERSION, YAEGI_VERSION, WASM_FILE, WASM_SHA256, String(WASM_BYTES)]) expect(theirs).toContain(value);
    expect(WASM_EXEC).toBe(readFileSync(resolve(web, 'src/complabs/go/wasm_exec.js'), 'utf8'));
  });

  it('fetches the interpreter from danitex\'s own address, and its page keeps a program\'s text from ending the script', () => {
    expect(goWasmURL('https://app.danitex.org')).toBe(`https://app.danitex.org/golab/${WASM_FILE}`);
    for (const lang of ['python', 'go'] as const) {
      const page = runnerPage(lang, 'https://app.danitex.org');
      // One script element, opened once and closed once: nothing inside the worker's text closes it early.
      expect(page.split('<script>')).toHaveLength(2);
      expect(page.split('</script>')).toHaveLength(2);
      expect(page).not.toContain('<!--');
    }
  });
});

describe('the WebAssembly', () => {
  it('is the build that build.ts names', () => {
    const bytes = readFileSync(wasmPath);
    expect(bytes.length).toBe(WASM_BYTES);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(WASM_SHA256);
  });
});

describe('running a program', () => {
  it('prints, reads its input line by line, and shows what was typed as a terminal does', async () => {
    const r = await ran(lessons[3]!.example, 'Bola\n2010');
    expect(r.error).toBeNull();
    expect(r.stdout).toBe('What is your name? Bola\nIn what year were you born? 2010\nHello, Bola\nIn 2030 you will be 20\n');
    expect(r.printed).toBe('What is your name? In what year were you born? Hello, Bola\nIn 2030 you will be 20\n');
  });

  it('refuses what Go refuses, with Go’s words and its line, put plainly', async () => {
    const unused = await ran(lessons[2]!.example);
    expect(unused.error).toMatchObject({ type: 'compile', line: 5, message: '"os" imported and not used', more: 1 });
    expect(plain(unused.error!)).toBe('Line 5: The package os is imported but nothing uses it. Go will not run a program that imports a package it does not use: delete it from the import list, or use it. Go found 1 more error after this one: put this one right first, then run it again. Go says: "os" imported and not used');
    const declared = await ran(main('    x := 5\n    fmt.Println("x is not this")'));
    expect(plain(declared.error!)).toMatch(/^Line 8: x is declared but never used\. .* Go says: declared and not used: x$/);
    const brace = await ran('package main\n\nimport "fmt"\n\nfunc main()\n{\n\tfmt.Println(1)\n}\n');
    expect(plain(brace.error!)).toMatch(/^Line 6: The opening brace \{ must be on the same line/);
    const types = await ran(main('    var total float64\n    total = 2 * 3\n    n := 4\n    total = total + n\n    fmt.Println(total)'));
    expect(types.error).toMatchObject({ line: 11 });
    expect(plain(types.error!)).toMatch(/Go will not mix float64 and int .* Go says: invalid operation: total \+ n \(mismatched types float64 and int\)$/);
    const text = await ran(main('    var n int = "5"\n    fmt.Println(n)'));
    expect(plain(text.error!)).toMatch(/^Line 8: A string is used where an int is needed\. .*strconv\.Atoi/);
    const atoi = await ran(main('    n := strconv.Atoi("5")\n    fmt.Println(n)', 'strconv'));
    expect(plain(atoi.error!)).toMatch(/strconv\.Atoi gives back 2 values, but 1 name is there to take them\..* n, _ := strconv\.Atoi\(text\)/);
    const capital = await ran(main('    fmt.println("hi")'));
    expect(plain(capital.error!)).toMatch(/^Line 8: fmt\.println does not exist\. .* it is fmt\.Println\./);
    const elsewhere = await ran(main('    if 1 > 0 {\n        fmt.Println(1)\n    }\n    else {\n        fmt.Println(2)\n    }'));
    expect(elsewhere.error).toMatchObject({ type: 'compile', line: 11 });
    expect(plain(elsewhere.error!)).toMatch(/else must be on the same line as the closing brace/);
    const nomain = await ran('package main\n\nfunc add(a, b int) int {\n\treturn a + b\n}\n');
    expect(plain(nomain.error!)).toMatch(/^Every Go program needs func main\(\)/);
    const time = await ran('package main\n\nimport "time"\n\nfunc main() {\n\ttime.Sleep(1)\n}\n');
    expect(plain(time.error!)).toMatch(/^Line 3: This lab has the packages fmt, bufio, os, strconv, strings, math and sort; time is not one of them\./);
  });

  it('says where a running program stopped, and what it did', async () => {
    const div = await ran(prog('package main\n\nimport "fmt"\n\nfunc share(total, people int) int {\n    return total / people\n}\n\nfunc main() {\n    fmt.Println("start")\n    fmt.Println(share(100, 0))\n}\n'));
    expect(div.stdout).toBe('start\n');
    expect(plain(div.error!)).toBe('The program stopped while it was running, in func share: it divided a whole number by zero. Go says: panic: runtime error: integer divide by zero');
    const index = await ran(main('    scores := []int{72, 58, 90}\n    fmt.Println(scores[3])'));
    expect(plain(index.error!)).toMatch(/^The program stopped while it was running, in func main: it asked for an element the slice does not have.* Go says: panic: runtime error: index out of range$/);
    const map = await ran(main('    var votes map[string]int\n    votes["Ada"]++\n    fmt.Println(votes)'));
    expect(plain(map.error!)).toMatch(/a map that was never made/);
  });

  it('calls a function in the program and gives its value, checked as Go checks a call', async () => {
    const code = prog('package main\n\nimport "fmt"\n\nfunc double(x int) int {\n    return x * 2\n}\n\nfunc show(x int) {\n    fmt.Println(x)\n}\n\nfunc main() {\n    fmt.Println("main runs once")\n}\n');
    const r = await ran(code, '', ['double(4)', 'show(2)', 'nothing(1)']);
    expect(r.printed).toBe('main runs once\n');
    expect(r.results[0]).toEqual({ ok: true, value: 8 });
    expect(r.results[1]).toMatchObject({ ok: false, error: { message: 'show(2) (no value) used as value' } });
    expect(plain((r.results[1] as { error: CodeRun['error'] }).error!)).toMatch(/gives nothing back.*return; fmt\.Println only shows it/);
    expect(r.results[2]).toMatchObject({ ok: false, error: { message: 'undefined: nothing' } });
  });

  it('stops a program that floods the screen, and one that never ends is timed out, and Go comes back', async () => {
    const flood = await ran(main('    for {\n        fmt.Println("again")\n    }'));
    expect(plain(flood.error!)).toMatch(/printed far too much/);
    expect(await run({ code: main('    for {\n    }\n    fmt.Println("never")'), stdin: '', calls: [] })).toBe('timeout');
    expect((await ran(main('    fmt.Println("back")'))).printed).toBe('back\n');
  });
});

describe('judging a test', () => {
  const t: CodeTest = { says: 's', stdin: '5', lines: ['15'] };
  it('looks at the last lines printed, so prompts do not matter, and says when the program read too far', async () => {
    expect(judge(t, await ran(main('    fmt.Print("n: ")\n    fmt.Println("working")\n    fmt.Println(15)'), '5')).passed).toBe(true);
    expect(judge(t, await ran(main('    fmt.Println(14)'))).why).toBe('It should end by printing "15"; it printed "14".');
    const greedy = main('    in := bufio.NewScanner(os.Stdin)\n    in.Scan()\n    in.Scan()\n    fmt.Println(in.Text())', 'bufio', 'os');
    expect(judge(t, await ran(greedy, '5')).why).toBe('It should end by printing "15"; it printed nothing. (It also tried to read more input than the test gave it: it reads more values than it was asked to.)');
  });

  it('writes values as Go does, and checks a program’s text when it is told not to use a package', () => {
    expect(goValue([1, 2, 3])).toBe('[1 2 3]');
    expect(goValue('A')).toBe('"A"');
    expect(goValue(1.5)).toBe('1.5');
    const own = by('bubble-sort').tests.find((x) => x.forbids)!;
    expect(judge(own, null, 'sort.Ints(numbers)').passed).toBe(false);
    expect(judge(own, null, 'numbers[j], numbers[j+1] = numbers[j+1], numbers[j]').passed).toBe(true);
  });
});

describe('the Go tasks', () => {
  const all: CodeTask[] = [...lessons.map((l) => l.task), ...practice, ...mastery];

  it('have different ids, tests that say what they test, and Go indented with tabs', () => {
    expect(new Set(all.map((t) => t.id)).size).toBe(all.length);
    for (const t of all) {
      expect(t.tests.length).toBeGreaterThan(0);
      expect(new Set(t.tests.map((x) => x.says)).size).toBe(t.tests.length);
    }
    expect(mastery.every((t) => t.starter === '' && t.how.length === 0)).toBe(true);
    for (const code of [...all.flatMap((t) => [t.starter, t.solution]), ...lessons.map((l) => l.example)]) expect(code).not.toMatch(/^ /m);
  });

  it.each(all.map((t) => [t.id, t] as const))('%s: its solution passes every test, and what it starts with does not', async (_, task) => {
    expect((await check(task, task.solution)).filter((r) => !r.passed)).toEqual([]);
    expect((await check(task, task.starter)).every((r) => r.passed)).toBe(false);
  });

  it.each(lessons.filter((l) => l.id !== 'errors').map((l) => [l.id, l] as const))('lesson %s: its example runs without an error', async (_, lesson) => {
    const r = await ran(lesson.example, lesson.exampleInput ?? '');
    expect(r.error).toBeNull();
    expect(r.stdout.length).toBeGreaterThan(0);
  });

  it('the lesson on errors has an example with the two errors that surprise beginners, and a starter Go refuses', async () => {
    expect((await ran(lessons[2]!.example)).error).toMatchObject({ type: 'compile', message: '"os" imported and not used', more: 1 });
    expect((await ran(lessons[2]!.example.replace('    "os"\n', '').replace('\t"os"\n', ''))).error).toMatchObject({ type: 'compile', message: 'declared and not used: discount' });
    expect((await ran(lessons[2]!.task.starter)).error).toMatchObject({ type: 'compile', message: '"strings" imported and not used', more: 2 });
  });

  it('are not passed by typing in the answer', async () => {
    expect(await failedSays(by('welcome'), main('    fmt.Println("Welcome to Go")\n    fmt.Println("7 x 8 = 56")'))).toEqual(['The 56 is worked out by the program, not typed in']);
    expect(await failedSays(by('fix-it'), main('    fmt.Println("Cost: 1350")'))).toEqual(['The 1350 is worked out by the program, not typed in']);
    expect((await check(by('sum-to-n'), main('    fmt.Println(15)'))).filter((r) => r.passed)).toHaveLength(1);
  });

  it('catch whole-number division where a fraction is wanted', async () => {
    const avg3 = by('average-3').solution.replace('average := float64(total) / 3', 'average := total / 3').replace('%.2f', '%d');
    expect(await failedSays(by('average-3'), avg3)).toEqual(['It prints 245, then 81.67']);
    const avgFn = by('average').solution.replace('return float64(total) / float64(len(numbers))', 'return float64(total / len(numbers))');
    expect(await failedSays(by('average'), avgFn)).toEqual(['average([]int{1, 2}) gives 1.5']);
    const avgN = by('average-n').solution.replace('float64(total) / float64(n)', 'total / n');
    expect(await failedSays(by('average-n'), avgN)).toEqual(['With 2 numbers 3 and 4 it prints 3.5']);
  });

  it('catch the usual mistakes: a loop one short, a largest or smallest begun at 0, a band’s edge', async () => {
    expect((await check(by('sum-to-n'), by('sum-to-n').solution.replace('i <= n', 'i < n'))).some((r) => r.passed)).toBe(false);
    // The first number is compared like the rest, against a largest (or a smallest) begun at 0.
    const begun = (which: 'largest' | 'smallest') => by('largest-smallest').solution
      .replace('largest, smallest := first, first', `largest, smallest := first, first\n\t${which} = 0\n\tif first ${which === 'largest' ? '>' : '<'} ${which} {\n\t\t${which} = first\n\t}`);
    expect(await failedSays(by('largest-smallest'), begun('largest'))).toEqual(['With 4 numbers -5, -2, -9, -3 it prints -2, then -9']);
    expect(await failedSays(by('largest-smallest'), begun('smallest'))).toEqual(['With 3 numbers 4, 9, 2 it prints 9, then 2', 'With 3 numbers 5, 6, 7 it prints 7, then 5', 'With 1 number 7 it prints 7, then 7']);
    const edge = by('check-grade').solution.replace(/>= (\d0)/g, '> $1');
    expect(await failedSays(by('check-grade'), edge)).toEqual(['grade(70) gives "A"', 'grade(60) gives "B"']);
  });

  it('catch a search that finds the last place, and one that stops short', async () => {
    const last = by('search').solution.replace('return i\n', 'found := i\n\t\t\t_ = found\n').replace('\treturn -1\n}', '\tfor i := len(numbers) - 1; i >= 0; i-- {\n\t\tif numbers[i] == target {\n\t\t\treturn i\n\t\t}\n\t}\n\treturn -1\n}');
    expect(await failedSays(by('search'), last)).toEqual(['search([]int{4, 7, 9, 7}, 7) gives 1']);
    const short = by('search').solution.replace('i < len(numbers)', 'i < len(numbers)-1');
    expect(await failedSays(by('search'), short)).toEqual(['search([]int{4, 7, 9}, 9) gives 2']);
  });

  it('catch a sort of one pass, the wrong way round, or done by the sort package', async () => {
    const onePass = by('bubble-sort').solution.replace('pass < len(numbers)-1', 'pass < 1');
    expect(await failedSays(by('bubble-sort'), onePass)).toEqual(['bubbleSort([]int{5, 1, 4, 2, 8}) gives [1 2 4 5 8]', 'bubbleSort([]int{3, 2, 1}) gives [1 2 3]', 'bubbleSort([]int{4, 1, 4, 2}) gives [1 2 4 4]']);
    const library = prog('package main\n\nimport "sort"\n\nfunc bubbleSort(numbers []int) []int {\n    sort.Ints(numbers)\n    return numbers\n}\n\nfunc main() {}\n');
    expect(await failedSays(by('bubble-sort'), library)).toEqual(['It sorts with its own loops, not the sort package']);
    const upward = by('check-sort-down').solution.replace('scores[j] < scores[j+1]', 'scores[j] > scores[j+1]');
    expect((await failedSays(by('check-sort-down'), upward)).length).toBe(3);
  });

  it('catch votes printed in the order they came, and a winner taken as the first name', async () => {
    const inOrder = prog(`package main

import (
    "bufio"
    "fmt"
    "os"
    "strconv"
)

func main() {
    in := bufio.NewScanner(os.Stdin)
    in.Scan()
    n, _ := strconv.Atoi(in.Text())
    votes := map[string]int{}
    names := []string{}
    for i := 0; i < n; i++ {
        in.Scan()
        if votes[in.Text()] == 0 {
            names = append(names, in.Text())
        }
        votes[in.Text()]++
    }
    for _, name := range names {
        fmt.Println(name, votes[name])
    }
}
`);
    expect(await failedSays(by('votes'), inOrder)).toEqual(['With Bola, Ada, Bola, Chidi, Bola it prints Ada 1, Bola 3, Chidi 1', 'With Musa, Ada, Musa, Ada it prints Ada 2, Musa 2', 'With Tunde, Ngozi, Femi, Ngozi it prints Femi 1, Ngozi 2, Tunde 1']);
    const firstName = inOrder.replace('for _, name := range names {\n\t\tfmt.Println(name, votes[name])\n\t}', 'fmt.Println(names[0], votes[names[0]])');
    expect(await failedSays(by('check-winner'), firstName)).toEqual(['With Musa, Ngozi, Ngozi, Musa, Ngozi, Femi it prints Ngozi 3', 'With Zainab, Ada, Ada, Ada it prints Ada 3']);
  });
});
