// Copied from web/src/complabs/go/go.ts; keep the two in step.
// The Go lab's lessons and tasks, and Go's words for its errors and
// values. Marking is the programming labs' own (../code/marking.ts); the
// programs are run by the lab's Go (tools/golab-wasm), which checks a
// program as the Go compiler does before running it. No React here.

import { io, judge as judgeWith, typed, type CodeRun, type CodeTask, type CodeTest, type Lesson, type Problem, type TestResult, type Words } from '../code/marking';

// A program as Go writes it: indented with tabs, as gofmt leaves it. The
// programs below are written with four spaces for each tab, for reading.
export const prog = (text: string) => `${text.replace(/^\n/, '').replace(/^(?: {4})+/gm, (s) => '\t'.repeat(s.length / 4))}`;

// A value as Go's fmt.Println shows it, with text in quotation marks.
export function goValue(v: unknown): string {
  if (typeof v === 'string') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(goValue).join(' ')}]`;
  if (v === null || v === undefined) return 'nil';
  if (typeof v === 'object') return `map[${Object.entries(v).map(([k, x]) => `${k}:${goValue(x)}`).join(' ')}]`;
  return String(v);
}

const call = (expr: string, want: unknown): CodeTest => ({ says: `${expr} gives ${goValue(want)}`, call: expr, want });
const own = (what: string): CodeTest => ({
  says: `It ${what} with its own loops, not the sort package`,
  forbids: { pattern: /\bsort\./, why: 'It uses the sort package: the task is to write the sorting yourself, with loops, comparisons and swaps.' },
});
const workedOut = (n: number): CodeTest => ({
  says: `The ${n} is worked out by the program, not typed in`,
  forbids: { pattern: new RegExp(`\\b${n}\\b`), why: `${n} is typed into the program. Let the program work it out from the values it is given.` },
});

// What Go's compile errors mean, in plain words. The first match is used.
const compiled: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^declared and not used: (\w+)/, (m) => `${m[1]} is declared but never used. Go will not run a program with a variable it does not use: use it, or delete the line that declares it. (This is on purpose: an unused variable is very often a misspelt name or a step left out.)`],
  [/^"([\w/]+)" imported and not used/, (m) => `The package ${m[1]} is imported but nothing uses it. Go will not run a program that imports a package it does not use: delete it from the import list, or use it.`],
  [/^undefined: (\w+)\.(\w+) \(but have (\w+)\)/, (m) => `${m[1]}.${m[2]} does not exist. The names a package lets you use begin with a capital letter: it is ${m[1]}.${m[3]}.`],
  [/^undefined: (\w+)\.(\w+)/, (m) => `The package ${m[1]} has nothing called ${m[2]}: check its spelling and its capitals.`],
  [/^undefined: (\w+)/, (m) => `${m[1]} is not declared: check its spelling and capitals, and that it is declared (with := or var) above this line, inside these braces or outside them.`],
  [/^no new variables on left side of :=/, () => ':= makes a new variable, but every name on its left already exists. To change a variable that already exists, use = instead.'],
  [/^(\w+) redeclared in this block/, (m) => `${m[1]} is declared twice in the same braces. Declare it once with := and change it after that with =.`],
  [/^assignment mismatch: (\d+) variables? but (.+?) returns? (\d+) values?/, (m) => `${m[2]} gives back ${m[3]} values, but ${m[1]} ${m[1] === '1' ? 'name is' : 'names are'} there to take them. strconv.Atoi, for one, gives the number and an error: write n, _ := strconv.Atoi(text), where _ throws the error away.`],
  [/mismatched types (\w+) and (\w+)/, (m) => `Go will not mix ${m[1]} and ${m[2]} in one calculation or comparison. Convert one of them first: float64(n) makes an int into a float64, and int(x) a float64 into an int.`],
  [/^cannot use .*\((?:untyped (\w+) constant|(?:variable|value) of (?:\w+ )?type ([\w.[\]]+))[^)]*\) as ([\w.[\]]+) value/, (m) => `A ${m[1] ?? m[2]} is used where ${article(m[3] ?? '')} ${m[3]} is needed. Go never changes a value's type by itself: strconv.Atoi turns text into an int, strconv.Itoa an int into text, and float64(n) an int into a float64.`],
  [/\(no value\) used as value/, () => 'The function gives nothing back, so there is no value to use. A function hands a value back with return; fmt.Println only shows it on the screen.'],
  [/^missing return/, () => 'The function says it returns a value, but it can reach its closing brace without a return. Every way through it must end in return.'],
  [/^too many return values|^not enough return values/, () => 'The return gives a different number of values from the number the function says it returns.'],
  [/^(?:not enough|too many) arguments in call to (\S+)/, (m) => `${m[1]} is given a different number of values from the number of parameters it has.`],
  [/is not used$/, () => 'A value is worked out and then nothing is done with it: store it in a variable, or print it.'],
  [/^non-boolean condition/, () => 'The condition of an if or a for must be true or false: a comparison such as score >= 50, not a number.'],
  [/^unexpected semicolon or newline before \{|^unexpected newline, expected \{/, () => 'The opening brace { must be on the same line as the func, if, else or for it belongs to. Go ends a line by itself, so a brace on the next line is read as a separate statement.'],
  [/^syntax error: else must be followed|^syntax error: unexpected else|^expected statement, found 'else'/, () => 'else must be on the same line as the closing brace before it: } else {'],
  [/^could not import (\S+)/, (m) => `This lab has the packages fmt, bufio, os, strconv, strings, math and sort; ${m[1]} is not one of them.`],
  [/is not available in this lab/, () => 'This lab has the parts of Go\'s library that a first course uses; this one is not among them.'],
  [/^function main is undeclared/, () => 'Every Go program needs func main() { … }: it is where the program starts.'],
  [/^func main must have no arguments/, () => 'func main takes nothing and gives nothing back: func main() {'],
  [/is not a program|^expected 'package'/, () => 'A Go program begins with package main, then its imports, then func main() { … }.'],
  [/^expected|^unexpected|^missing|^syntax error|^illegal|^string literal not terminated|^rune literal/, () => 'Go could not read the program: something is missing or out of place (a brace, a bracket, a quotation mark, a comma).'],
];

const article = (word: string) => (/^[aeiou]/.test(word) ? 'an' : 'a');

// What a panic means, in plain words.
const panics: [RegExp, string][] = [
  [/integer divide by zero/, 'it divided a whole number by zero'],
  [/index out of range/, 'it asked for an element the slice does not have: the first is at index 0, and the last at index len(s) - 1'],
  [/assignment to entry in nil map/, 'it stored a value in a map that was never made: make one with map[string]int{} or make(map[string]int)'],
  [/nil pointer dereference/, 'it used something that was never made (a nil value)'],
];

// A Go error in plain words, beside Go's own.
export function plain(p: Problem): string {
  if (p.type === 'compile') {
    const found = compiled.find(([re]) => re.test(p.message));
    const says = found ? found[1](p.message.match(found[0]) as RegExpMatchArray) : 'Go will not run the program.';
    const where = p.line ? `Line ${p.line}: ` : '';
    const more = p.more ? ` Go found ${p.more} more ${p.more === 1 ? 'error' : 'errors'} after this one: put this one right first, then run it again.` : '';
    return `${where}${says}${more} Go says: ${p.message}`;
  }
  if (p.type === 'panic') {
    const what = panics.find(([re]) => re.test(p.message))?.[1];
    return `The program stopped while it was running${p.func ? `, in func ${p.func}` : ''}${what ? `: ${what}` : ''}. Go says: panic: ${p.message}`;
  }
  if (p.type === 'exit') return `The program ended itself with os.Exit before it finished. Go says: ${p.message}`;
  if (p.type === 'output') return 'The program printed far too much and was stopped: a loop is probably not stopping.';
  return `The program stopped with an error. Go says: ${p.message}`;
}

export const words: Words = {
  plain,
  value: goValue,
  wantedMoreHint: '(It also tried to read more input than the test gave it: it reads more values than it was asked to.)',
};

// One test's verdict from the run made for it.
export const judge = (t: CodeTest, run: CodeRun | 'timeout' | null, code?: string): TestResult => judgeWith(words, t, run, code);

const imports = (...pkgs: string[]) => (pkgs.length === 1 ? `import "${pkgs[0]}"` : `import (\n${pkgs.map((p) => `    "${p}"`).join('\n')}\n)`);
// A program: package main, its imports, then the rest.
const program = (pkgs: string[], body: string) => prog(`package main\n\n${imports(...pkgs)}\n\n${body.replace(/^\n/, '')}`);
const reading = ['bufio', 'fmt', 'os', 'strconv'];
// The lines that make a scanner and read a whole number n.
const readN = '    in := bufio.NewScanner(os.Stdin)\n    in.Scan()\n    n, _ := strconv.Atoi(in.Text())\n';

// The grades used in the lab's tasks.
export const bands = 'A for 70 and above, B for 60 to 69, C for 50 to 59, D for 40 to 49, F below 40';
const table = (n: number) => Array.from({ length: 12 }, (_, i) => `${n} x ${i + 1} = ${n * (i + 1)}`);

export const lessons: readonly Lesson[] = [
  {
    id: 'program', title: 'A Go program',
    explains: [
      'A Go program is a file of instructions. `package main` says the file is a program to be run. `import "fmt"` brings in the package fmt (short for format), which prints.',
      '`func main() { … }` is where the program starts. The instructions between its braces are carried out one after another, from the top, and the program ends at main\'s closing brace.',
      '`fmt.Println` prints its values with a space between each, then ends the line. Text goes in double quotation marks. A name taken from a package begins with a capital letter: `fmt.Println`, never `fmt.println`.',
      'The opening brace `{` goes at the end of the line it belongs to, never on a line of its own: Go ends each line by itself, so a brace on the next line is read as a separate statement, and Go refuses it.',
    ],
    example: program(['fmt'], `
func main() {
    fmt.Println("Hello from Go")
    fmt.Println("2 + 3 =", 2+3)
    fmt.Println("Lagos", "Kano", "Enugu")
}
`),
    task: {
      id: 'welcome', title: 'Two lines',
      ask: 'Make the program print `Welcome to Go` on its first line and `7 x 8 = 56` on its second, with the 56 worked out by the program from `7 * 8`.',
      starter: program(['fmt'], `
func main() {
    fmt.Println("Hello")
}
`),
      tests: [io('It prints Welcome to Go, then 7 x 8 = 56', '', 'Welcome to Go', '7 x 8 = 56'), workedOut(56)],
      how: ['Change the text in quotation marks to `Welcome to Go`.', 'Add a second line under it: `fmt.Println("7 x 8 =", 7*8)`. Println puts a space between the text and the number.'],
      solution: program(['fmt'], `
func main() {
    fmt.Println("Welcome to Go")
    fmt.Println("7 x 8 =", 7*8)
}
`),
    },
  },
  {
    id: 'variables', title: 'Variables and types',
    explains: [
      'A variable is a named place in memory that holds a value. In Go every variable has a type, fixed when it is declared: `int` for whole numbers, `float64` for numbers with a decimal point, `string` for text, and `bool` for `true` or `false`.',
      '`var age int = 15` declares a variable and gives it a value. Inside a function, `age := 15` does the same and Go works out the type from the value: 15 makes an int, 1.5 a float64, `"Ada"` a string. `:=` makes a new variable; `=` changes one that already exists.',
      'Arithmetic is `+ - * /` and `%` (the remainder). One int divided by another gives an int, with the fraction thrown away: `7 / 2` is 3. To get 3.5 the values must be float64: `float64(7) / 2`.',
      '`fmt.Printf` prints to a pattern: `%d` is replaced by an int, `%s` by a string, `%.2f` by a float64 to two decimal places, and `\\n` ends the line.',
    ],
    example: program(['fmt'], `
func main() {
    name := "Ada"
    age := 15
    var height float64 = 1.62
    fmt.Println(name, "is", age)
    fmt.Println("Next year:", age+1)
    fmt.Println("7 / 2 =", 7/2, "and 7 % 2 =", 7%2)
    fmt.Printf("%s is %.2f m tall\\n", name, height)
}
`),
    task: {
      id: 'average-3', title: 'Total and average',
      ask: 'Three test scores, 70, 85 and 90, are in int variables. Print their total, then their average to two decimal places.',
      starter: program(['fmt'], `
func main() {
    a := 70
    b := 85
    c := 90
    total := a + b + c
    fmt.Println(total)
    // print the average to two decimal places
}
`),
      tests: [io('It prints 245, then 81.67', '', '245', '81.67')],
      how: ['`total / 3` is an int divided by an int: it gives 81, not 81.67.', 'Make the total a float64 first: `average := float64(total) / 3`', 'Print it to two decimal places: `fmt.Printf("%.2f\\n", average)`'],
      solution: program(['fmt'], `
func main() {
    a := 70
    b := 85
    c := 90
    total := a + b + c
    fmt.Println(total)
    average := float64(total) / 3
    fmt.Printf("%.2f\\n", average)
}
`),
    },
  },
  {
    id: 'errors', title: 'When Go will not run it',
    explains: [
      'Before a Go program runs, the whole of it is checked. If anything is wrong, none of it runs, and Go says what is wrong and on which line. That is a compile error. Here it is put in plain words, with Go\'s own words after them.',
      'Two of Go\'s rules surprise beginners. A variable that is declared and never used is an error: `declared and not used`. A package that is imported and never used is an error too: `"os" imported and not used`. They are errors on purpose, because a name that is never used is very often a misspelling or a step left out. Use it, or delete it.',
      'Go never changes a value from one type to another by itself. An int cannot be stored in a float64 variable, nor added to a float64: convert it with `float64(n)`. Text is turned into a number with `strconv.Atoi`, in the next lesson.',
      'Put the first error right first, and run the program again. One mistake can cause others further down, and they often go away with it.',
    ],
    example: program(['fmt', 'os'], `
func main() {
    price := 250
    quantity := 4
    discount := 50
    fmt.Println("Total:", price*quantity)
}
`),
    task: {
      id: 'fix-it', title: 'Put it right',
      ask: 'This program should print the cost of 3 exercise books at ₦450 each, Cost: 1350, but Go will not run it. Correct it, so that it prints Cost: 1350 with the 1350 worked out by the program.',
      starter: program(['fmt', 'strings'], `
func main() {
    price := 450
    books := 3
    var cost float64
    cost = price * books
    total := cost
    fmt.Println("Cost:", cost)
}
`),
      tests: [io('It prints Cost: 1350', '', 'Cost: 1350'), workedOut(1350)],
      how: ['Run it and read the first error: `strings` is imported, but nothing uses it. Delete it from the import list.', 'cost is a float64, but `price * books` is an int, and Go will not put an int into a float64 by itself. Make cost an int: replace the two lines with `cost := price * books`', '`total` is declared and never used: delete its line.'],
      solution: program(['fmt'], `
func main() {
    price := 450
    books := 3
    cost := price * books
    fmt.Println("Cost:", cost)
}
`),
    },
  },
  {
    id: 'input', title: 'Input',
    explains: [
      'To read what is typed, a program makes a scanner on `os.Stdin`, the keyboard: `in := bufio.NewScanner(os.Stdin)`. Each `in.Scan()` then reads one line, and `in.Text()` gives that line. In this lab the Input box holds what would be typed, one value on each line.',
      'A line is text (a string), even when digits were typed. `strconv.Atoi` turns text into an int, and gives back two values: the number, and an error saying whether the text was a whole number. `n, _ := strconv.Atoi(in.Text())` keeps the number; the blank name `_` throws the error away, and n is 0 if the text was not a whole number.',
      'For a number with a decimal point: `x, _ := strconv.ParseFloat(in.Text(), 64)`.',
      '`fmt.Print` prints without ending the line, which suits a question to be answered on the same line.',
    ],
    example: program(reading, `
func main() {
    in := bufio.NewScanner(os.Stdin)
    fmt.Print("What is your name? ")
    in.Scan()
    name := in.Text()
    fmt.Print("In what year were you born? ")
    in.Scan()
    year, _ := strconv.Atoi(in.Text())
    fmt.Println("Hello,", name)
    fmt.Println("In 2030 you will be", 2030-year)
}
`),
    exampleInput: 'Bola\n2010',
    task: {
      id: 'add', title: 'Add two numbers',
      ask: 'Read two whole numbers, one on each line, and print their sum.',
      starter: program(reading, `
func main() {
    in := bufio.NewScanner(os.Stdin)
    in.Scan()
    a, _ := strconv.Atoi(in.Text())
    // read the second number, then print the sum
    fmt.Println(a)
}
`),
      tests: [io('With 3 and 4 it prints 7', typed(3, 4), '7'), io('With 10 and -2 it prints 8', typed(10, -2), '8'), io('With 250 and 750 it prints 1000', typed(250, 750), '1000')],
      how: ['Each `in.Scan()` reads the next line.', 'in.Scan() again, then `b, _ := strconv.Atoi(in.Text())`', '`fmt.Println(a + b)`'],
      solution: program(reading, `
func main() {
    in := bufio.NewScanner(os.Stdin)
    in.Scan()
    a, _ := strconv.Atoi(in.Text())
    in.Scan()
    b, _ := strconv.Atoi(in.Text())
    fmt.Println(a + b)
}
`),
    },
  },
  {
    id: 'if', title: 'if and else',
    explains: [
      '`if` makes a decision: the statements in its braces are carried out only when its condition is true. `else` gives the statements for when it is not.',
      'The condition needs no brackets, but the braces are always needed, even round one statement. else goes on the same line as the closing brace before it: `} else {`.',
      'Comparisons: `==` equal to, `!=` not equal to, `<`, `>`, `<=` and `>=`. One `=` stores a value; two compare. `&&` is and, `||` is or, `!` is not.',
      '`else if` tests another condition when the ones above it were false, so in a chain only the first true branch is carried out.',
    ],
    example: program(reading, `
func main() {
    in := bufio.NewScanner(os.Stdin)
    in.Scan()
    age, _ := strconv.Atoi(in.Text())
    if age >= 18 {
        fmt.Println("You may vote")
    } else {
        fmt.Println("You may not vote yet")
    }
}
`),
    exampleInput: '16',
    task: {
      id: 'pass', title: 'Pass or fail',
      ask: 'Read a score. Print `Pass` if it is 50 or more, and `Fail` otherwise.',
      starter: program(reading, `
func main() {
    in := bufio.NewScanner(os.Stdin)
    in.Scan()
    score, _ := strconv.Atoi(in.Text())
    fmt.Println(score)
}
`),
      tests: [io('With 50 it prints Pass', '50', 'Pass'), io('With 49 it prints Fail', '49', 'Fail'), io('With 83 it prints Pass', '83', 'Pass'), io('With 0 it prints Fail', '0', 'Fail')],
      how: ['Replace the last line with: `if score >= 50 {`', 'Inside the braces: `fmt.Println("Pass")`', 'Then `} else {` with `fmt.Println("Fail")` inside, and a closing `}`.'],
      solution: program(reading, `
func main() {
    in := bufio.NewScanner(os.Stdin)
    in.Scan()
    score, _ := strconv.Atoi(in.Text())
    if score >= 50 {
        fmt.Println("Pass")
    } else {
        fmt.Println("Fail")
    }
}
`),
    },
  },
  {
    id: 'loops', title: 'for loops',
    explains: [
      'Go has one loop, `for`. Its usual form has three parts: `for i := 1; i <= 5; i++ { … }` starts i at 1, carries out the braces while `i <= 5` is true, and adds 1 to i (`i++`) after each time round.',
      'With only a condition, `for count > 0 { … }` repeats for as long as the condition is true: the while loop of other languages. Something inside must change the condition, or the loop never ends. `for { … }` on its own repeats until a `break`.',
      'To add things up, start a total at 0 before the loop and add to it inside: `total += i` is short for `total = total + i`.',
    ],
    example: program(['fmt'], `
func main() {
    for i := 1; i <= 5; i++ {
        fmt.Println(i, "squared is", i*i)
    }

    count := 3
    for count > 0 {
        fmt.Println(count)
        count--
    }
    fmt.Println("Go!")
}
`),
    task: {
      id: 'sum-to-n', title: 'Sum of 1 to n',
      ask: 'Read a whole number n. Print the sum of all the whole numbers from 1 to n.',
      starter: program(reading, `
func main() {
${readN}    total := 0
    fmt.Println(n, total)
}
`),
      tests: [io('With 5 it prints 15', '5', '15'), io('With 10 it prints 55', '10', '55'), io('With 1 it prints 1', '1', '1'), io('With 100 it prints 5050', '100', '5050')],
      how: ['`for i := 1; i <= n; i++ {` goes from 1 to n; `i < n` would stop at n - 1.', 'Inside the braces: `total += i`', 'After the loop\'s closing brace: `fmt.Println(total)`'],
      solution: program(reading, `
func main() {
${readN}    total := 0
    for i := 1; i <= n; i++ {
        total += i
    }
    fmt.Println(total)
}
`),
    },
  },
  {
    id: 'slices', title: 'Slices',
    explains: [
      'A slice holds several values of one type under one name: `scores := []int{72, 58, 90}`. Each has a position, its index, counted from 0: `scores[0]` is 72 and `scores[2]` is 90.',
      '`len(scores)` is how many there are. `append` adds to the end and gives back the longer slice, which must be stored: `scores = append(scores, 64)`.',
      '`for i, s := range scores { … }` goes through the slice, with i as each index and s as each value. When the index is not wanted, write `_` in its place: `for _, s := range scores`. (An i that is never used is the declared and not used error.)',
      'Asking for an index the slice does not have, such as `scores[4]` when there are four, stops the program: index out of range.',
    ],
    example: program(['fmt'], `
func main() {
    scores := []int{72, 58, 90}
    scores = append(scores, 64)
    fmt.Println("There are", len(scores), "scores")
    fmt.Println("The first is", scores[0])
    for i, s := range scores {
        fmt.Println(i, s)
    }
}
`),
    task: {
      id: 'largest', title: 'The largest in a slice',
      ask: 'Read a whole number n, then n numbers, one on each line. Put them in a slice and print the largest.',
      starter: program(reading, `
func main() {
${readN}    numbers := []int{}
    for i := 0; i < n; i++ {
        in.Scan()
        x, _ := strconv.Atoi(in.Text())
        numbers = append(numbers, x)
    }
    // find the largest and print it
    fmt.Println(numbers)
}
`),
      tests: [io('With 3 numbers 4, 9, 2 it prints 9', typed(3, 4, 9, 2), '9'), io('With 4 numbers -5, -2, -9, -3 it prints -2', typed(4, -5, -2, -9, -3), '-2'), io('With 1 number 7 it prints 7', typed(1, 7), '7'), io('With 5 numbers 1, 2, 3, 4, 50 it prints 50', typed(5, 1, 2, 3, 4, 50), '50')],
      how: ['Take the first number as the largest so far: `largest := numbers[0]`', 'Go through the slice: `for _, x := range numbers`. If `x > largest`, then `largest = x`.', 'After the loop, `fmt.Println(largest)`. Starting from 0 instead of the first number goes wrong when every number is negative.'],
      solution: program(reading, `
func main() {
${readN}    numbers := []int{}
    for i := 0; i < n; i++ {
        in.Scan()
        x, _ := strconv.Atoi(in.Text())
        numbers = append(numbers, x)
    }
    largest := numbers[0]
    for _, x := range numbers {
        if x > largest {
            largest = x
        }
    }
    fmt.Println(largest)
}
`),
    },
  },
  {
    id: 'maps', title: 'Maps',
    explains: [
      'A map looks a value up by a key, as a dictionary looks up a meaning by a word. `votes := map[string]int{}` makes an empty map from names (string) to counts (int).',
      '`votes["Ada"] = 3` stores a value under a key. Reading a key that is not there gives the zero value of the type, 0 for an int, so `votes[name]++` counts a name whether or not it has been seen before.',
      '`n, found := votes["Bola"]` also says whether the key is there. `delete(votes, "Ada")` removes one, and `len(votes)` is how many keys there are.',
      '`for name, count := range votes` goes through a map, but in no fixed order: Go changes it from run to run on purpose. To print in alphabetical order, put the keys in a slice, sort it with `sort.Strings`, and go through the slice.',
    ],
    example: program(['fmt', 'sort'], `
func main() {
    capitals := map[string]string{"Lagos": "Ikeja", "Kano": "Kano", "Rivers": "Port Harcourt"}
    capitals["Enugu"] = "Enugu"
    fmt.Println("The capital of Rivers State is", capitals["Rivers"])
    city, found := capitals["Oyo"]
    fmt.Printf("Oyo: %q %v\\n", city, found)

    states := []string{}
    for state := range capitals {
        states = append(states, state)
    }
    sort.Strings(states)
    for _, state := range states {
        fmt.Println(state, "-", capitals[state])
    }
}
`),
    task: {
      id: 'votes', title: 'Count the votes',
      ask: 'Read a whole number n, then n names, one on each line: the votes cast in a class election. Print each name with its number of votes, one name to a line, in alphabetical order, in the form: Ada 2',
      starter: program(reading, `
func main() {
${readN}    votes := map[string]int{}
    for i := 0; i < n; i++ {
        in.Scan()
        votes[in.Text()]++
    }
    fmt.Println(votes)
}
`),
      tests: [
        io('With Bola, Ada, Bola, Chidi, Bola it prints Ada 1, Bola 3, Chidi 1', typed(5, 'Bola', 'Ada', 'Bola', 'Chidi', 'Bola'), 'Ada 1', 'Bola 3', 'Chidi 1'),
        io('With Musa, Ada, Musa, Ada it prints Ada 2, Musa 2', typed(4, 'Musa', 'Ada', 'Musa', 'Ada'), 'Ada 2', 'Musa 2'),
        io('With Zainab, Zainab, Zainab it prints Zainab 3', typed(3, 'Zainab', 'Zainab', 'Zainab'), 'Zainab 3'),
        io('With Tunde, Ngozi, Femi, Ngozi it prints Femi 1, Ngozi 2, Tunde 1', typed(4, 'Tunde', 'Ngozi', 'Femi', 'Ngozi'), 'Femi 1', 'Ngozi 2', 'Tunde 1'),
      ],
      how: ['The counting is done: `votes[in.Text()]++` adds one to that name\'s count.', 'Put the names in a slice: `names := []string{}`, then `for name := range votes { names = append(names, name) }`.', '`sort.Strings(names)`, with `"sort"` added to the imports.', 'Go through the sorted slice: `for _, name := range names { fmt.Println(name, votes[name]) }`'],
      solution: program([...reading.slice(0, 3), 'sort', 'strconv'], `
func main() {
${readN}    votes := map[string]int{}
    for i := 0; i < n; i++ {
        in.Scan()
        votes[in.Text()]++
    }
    names := []string{}
    for name := range votes {
        names = append(names, name)
    }
    sort.Strings(names)
    for _, name := range names {
        fmt.Println(name, votes[name])
    }
}
`),
    },
  },
  {
    id: 'functions', title: 'Functions',
    explains: [
      'A function is a named set of instructions that can be used again and again. `func average(numbers []int) float64 { … }` begins one: its name, its parameters in brackets, each with its type after its name, and then the type of the value it gives back.',
      '`return` hands that value back to whoever called the function, and ends the function. A function that says it returns a value must return one on every way through it, or Go refuses it: `missing return`.',
      '`return` is not `fmt.Println`. A function that prints its answer shows it on the screen but gives nothing back, so the answer cannot be used in a calculation.',
      'A function can give back more than one value, as `strconv.Atoi` does: `func divide(a, b int) (int, int) { return a / b, a % b }`.',
    ],
    example: program(['fmt'], `
func square(x int) int {
    return x * x
}

func divide(a, b int) (int, int) {
    return a / b, a % b
}

func main() {
    fmt.Println(square(4))
    fmt.Println(square(3) + square(4))
    q, r := divide(17, 5)
    fmt.Println("17 / 5 is", q, "remainder", r)
}
`),
    task: {
      id: 'average', title: 'An average function',
      ask: 'Write a function `average(numbers []int) float64` that returns the average of the numbers in a slice.',
      starter: program(['fmt'], `
func average(numbers []int) float64 {
    // add the numbers up, then divide by how many there are
    return 0
}

func main() {
    fmt.Println(average([]int{2, 4, 6}))
}
`),
      tests: [call('average([]int{2, 4, 6})', 4), call('average([]int{10})', 10), call('average([]int{1, 2})', 1.5), call('average([]int{50, 60, 70, 80})', 65)],
      how: ['Start `total := 0` and add each number: `for _, x := range numbers { total += x }`', '`total` and `len(numbers)` are both int, and an int divided by an int throws the fraction away. Convert both: `float64(total) / float64(len(numbers))`', '`return` that.'],
      solution: program(['fmt'], `
func average(numbers []int) float64 {
    total := 0
    for _, x := range numbers {
        total += x
    }
    return float64(total) / float64(len(numbers))
}

func main() {
    fmt.Println(average([]int{2, 4, 6}))
}
`),
    },
  },
];

const gradeIf = `
    if score >= 70 {
        return "A"
    } else if score >= 60 {
        return "B"
    } else if score >= 50 {
        return "C"
    } else if score >= 40 {
        return "D"
    }
    return "F"
`;

// The algorithms the syllabus names, as whole programs and functions.
export const practice: readonly CodeTask[] = [
  {
    id: 'sum-n', title: 'Sum of n numbers',
    ask: 'Read a whole number n, then n whole numbers, one on each line. Print their sum.',
    starter: program(reading, `
func main() {
${readN}    fmt.Println(n)
}
`),
    tests: [io('With 3 numbers 4, 5, 6 it prints 15', typed(3, 4, 5, 6), '15'), io('With 1 number 9 it prints 9', typed(1, 9), '9'), io('With 4 numbers 10, -3, 0, 8 it prints 15', typed(4, 10, -3, 0, 8), '15')],
    how: ['Start `total := 0`.', 'Loop n times: `for i := 0; i < n; i++ {`', 'Each time, read a number and add it: `in.Scan()`, then `x, _ := strconv.Atoi(in.Text())`, then `total += x`. Print the total after the loop.'],
    solution: program(reading, `
func main() {
${readN}    total := 0
    for i := 0; i < n; i++ {
        in.Scan()
        x, _ := strconv.Atoi(in.Text())
        total += x
    }
    fmt.Println(total)
}
`),
  },
  {
    id: 'average-n', title: 'Average of n numbers',
    ask: 'Read a whole number n, then n whole numbers, one on each line. Print their average.',
    starter: program(reading, `
func main() {
${readN}    fmt.Println(n)
}
`),
    tests: [io('With 2 numbers 3 and 4 it prints 3.5', typed(2, 3, 4), '3.5'), io('With 4 numbers 50, 60, 70, 80 it prints 65', typed(4, 50, 60, 70, 80), '65'), io('With 1 number 7 it prints 7', typed(1, 7), '7')],
    how: ['Find the sum as before.', 'The average is the sum divided by n, but both are int: `total / n` throws the fraction away, so 3 and 4 give 3. Convert both: `float64(total) / float64(n)`.', '`fmt.Println` prints 65 for a float64 that is whole, and 3.5 for one that is not.'],
    solution: program(reading, `
func main() {
${readN}    total := 0
    for i := 0; i < n; i++ {
        in.Scan()
        x, _ := strconv.Atoi(in.Text())
        total += x
    }
    fmt.Println(float64(total) / float64(n))
}
`),
  },
  {
    id: 'largest-smallest', title: 'Largest and smallest',
    ask: 'Read a whole number n, then n whole numbers, one on each line. Print the largest, then on the next line the smallest.',
    starter: program(reading, `
func main() {
${readN}    fmt.Println(n)
}
`),
    tests: [io('With 3 numbers 4, 9, 2 it prints 9, then 2', typed(3, 4, 9, 2), '9', '2'), io('With 4 numbers -5, -2, -9, -3 it prints -2, then -9', typed(4, -5, -2, -9, -3), '-2', '-9'), io('With 3 numbers 5, 6, 7 it prints 7, then 5', typed(3, 5, 6, 7), '7', '5'), io('With 1 number 7 it prints 7, then 7', typed(1, 7), '7', '7')],
    how: ['Read the first number, and take it as both the largest and the smallest so far.', 'Then read the other n - 1 numbers: `for i := 1; i < n; i++ {`. If a number is greater than the largest, it becomes the largest; if it is less than the smallest, it becomes the smallest.', 'Starting either at 0 goes wrong: the largest of negative numbers, or the smallest of positive ones, would come out as 0.'],
    solution: program(reading, `
func main() {
${readN}    in.Scan()
    first, _ := strconv.Atoi(in.Text())
    largest, smallest := first, first
    for i := 1; i < n; i++ {
        in.Scan()
        x, _ := strconv.Atoi(in.Text())
        if x > largest {
            largest = x
        }
        if x < smallest {
            smallest = x
        }
    }
    fmt.Println(largest)
    fmt.Println(smallest)
}
`),
  },
  {
    id: 'search', title: 'Linear search',
    ask: 'Write a function `search(numbers []int, target int) int` that goes through the slice from the start and returns the index of the first place target is found, or `-1` if it is not there.',
    starter: program(['fmt'], `
func search(numbers []int, target int) int {
    return -1
}

func main() {
    fmt.Println(search([]int{4, 7, 9, 7}, 7))
}
`),
    tests: [call('search([]int{4, 7, 9, 7}, 7)', 1), call('search([]int{4, 7, 9}, 4)', 0), call('search([]int{4, 7, 9}, 9)', 2), call('search([]int{4, 7, 9}, 5)', -1), call('search([]int{}, 3)', -1)],
    how: ['Go through the indexes: `for i := 0; i < len(numbers); i++ {`', 'If `numbers[i] == target`, `return i` at once: that is the first place it is found.', 'After the loop, every number has been looked at and none was target: `return -1`.'],
    solution: program(['fmt'], `
func search(numbers []int, target int) int {
    for i := 0; i < len(numbers); i++ {
        if numbers[i] == target {
            return i
        }
    }
    return -1
}

func main() {
    fmt.Println(search([]int{4, 7, 9, 7}, 7))
}
`),
  },
  {
    id: 'bubble-sort', title: 'Bubble sort',
    ask: 'Write a function `bubbleSort(numbers []int) []int` that puts the numbers in order from smallest to largest with a bubble sort, and returns the slice.',
    starter: program(['fmt'], `
func bubbleSort(numbers []int) []int {
    // compare each pair of neighbours, and swap them if they are the wrong way round
    return numbers
}

func main() {
    fmt.Println(bubbleSort([]int{5, 1, 4, 2, 8}))
}
`),
    tests: [call('bubbleSort([]int{5, 1, 4, 2, 8})', [1, 2, 4, 5, 8]), call('bubbleSort([]int{3, 2, 1})', [1, 2, 3]), call('bubbleSort([]int{1, 2, 3})', [1, 2, 3]), call('bubbleSort([]int{4, 1, 4, 2})', [1, 2, 4, 4]), call('bubbleSort([]int{9})', [9]), own('sorts')],
    how: ['A bubble sort goes through the slice comparing each pair of neighbours and swapping them when they are the wrong way round. Each pass carries the largest still out of place to the end, so after `len(numbers) - 1` passes the slice is sorted.', 'One pass: `for j := 0; j < len(numbers)-1; j++ {` compares `numbers[j]` with `numbers[j+1]`.', 'If `numbers[j] > numbers[j+1]`, swap them. Go swaps two values in one line: `numbers[j], numbers[j+1] = numbers[j+1], numbers[j]`', 'Put the pass inside another loop that runs it `len(numbers) - 1` times: `for pass := 0; pass < len(numbers)-1; pass++ {`', '`return numbers` after both loops.'],
    solution: program(['fmt'], `
func bubbleSort(numbers []int) []int {
    for pass := 0; pass < len(numbers)-1; pass++ {
        for j := 0; j < len(numbers)-1; j++ {
            if numbers[j] > numbers[j+1] {
                numbers[j], numbers[j+1] = numbers[j+1], numbers[j]
            }
        }
    }
    return numbers
}

func main() {
    fmt.Println(bubbleSort([]int{5, 1, 4, 2, 8}))
}
`),
  },
  {
    id: 'grade', title: 'Grade a score',
    ask: `Read a score. Print its grade: ${bands}.`,
    starter: program(reading, `
func main() {
    in := bufio.NewScanner(os.Stdin)
    in.Scan()
    score, _ := strconv.Atoi(in.Text())
    fmt.Println(score)
}
`),
    tests: [io('With 70 it prints A', '70', 'A'), io('With 69 it prints B', '69', 'B'), io('With 60 it prints B', '60', 'B'), io('With 55 it prints C', '55', 'C'), io('With 40 it prints D', '40', 'D'), io('With 39 it prints F', '39', 'F'), io('With 100 it prints A', '100', 'A')],
    how: ['Test the highest band first: `if score >= 70 {`', '`else if` tries the next test only when those above it were false: `} else if score >= 60 {`', 'Finish with `} else {` for everything below 40.'],
    solution: program(reading, `
func main() {
    in := bufio.NewScanner(os.Stdin)
    in.Scan()
    score, _ := strconv.Atoi(in.Text())
    if score >= 70 {
        fmt.Println("A")
    } else if score >= 60 {
        fmt.Println("B")
    } else if score >= 50 {
        fmt.Println("C")
    } else if score >= 40 {
        fmt.Println("D")
    } else {
        fmt.Println("F")
    }
}
`),
  },
  {
    id: 'times-table', title: 'A times table',
    ask: 'Read a whole number n. Print its times table from 1 to 12, each line in the form: `7 x 1 = 7`',
    starter: program(reading, `
func main() {
${readN}    fmt.Println(n)
}
`),
    tests: [io('With 7 it prints the 7 times table, 7 x 1 = 7 to 7 x 12 = 84', '7', ...table(7)), io('With 12 it prints the 12 times table', '12', ...table(12))],
    how: ['`for i := 1; i <= 12; i++ {` goes from 1 to 12.', '`fmt.Printf("%d x %d = %d\\n", n, i, n*i)` prints one line: `%d`ch %d is replaced by the next value.'],
    solution: program(reading, `
func main() {
${readN}    for i := 1; i <= 12; i++ {
        fmt.Printf("%d x %d = %d\\n", n, i, n*i)
    }
}
`),
  },
];

// Not met in the lessons or in practice: for the mastery check.
export const mastery: readonly CodeTask[] = [
  {
    id: 'check-passes', title: 'Count the passes',
    ask: 'Read a whole number n, then n scores, one on each line. Print how many of the scores are 50 or more.',
    starter: '',
    tests: [io('With 4 scores 50, 49, 80, 12 it prints 2', typed(4, 50, 49, 80, 12), '2'), io('With 3 scores 10, 20, 30 it prints 0', typed(3, 10, 20, 30), '0'), io('With 1 score 99 it prints 1', typed(1, 99), '1'), io('With 5 scores 50, 50, 50, 50, 50 it prints 5', typed(5, 50, 50, 50, 50, 50), '5')],
    how: [],
    solution: program(reading, `
func main() {
${readN}    count := 0
    for i := 0; i < n; i++ {
        in.Scan()
        score, _ := strconv.Atoi(in.Text())
        if score >= 50 {
            count++
        }
    }
    fmt.Println(count)
}
`),
  },
  {
    id: 'check-grade', title: 'A grading function',
    ask: `Write a function \`grade(score int) string\` that returns the grade of a score as a letter: ${bands}.`,
    starter: '',
    tests: [call('grade(70)', 'A'), call('grade(69)', 'B'), call('grade(60)', 'B'), call('grade(59)', 'C'), call('grade(45)', 'D'), call('grade(39)', 'F'), call('grade(0)', 'F'), call('grade(100)', 'A')],
    how: [],
    solution: program(['fmt'], `
func grade(score int) string {${gradeIf}}

func main() {
    fmt.Println(grade(65))
}
`),
  },
  {
    id: 'check-sort-down', title: 'Highest first',
    ask: 'Write a function `sortDown(scores []int) []int` that puts the scores in order from highest to lowest and returns the slice. Sort them yourself, with loops, not with the sort package.',
    starter: '',
    tests: [call('sortDown([]int{58, 90, 72, 64})', [90, 72, 64, 58]), call('sortDown([]int{1, 2, 3, 4, 5})', [5, 4, 3, 2, 1]), call('sortDown([]int{40, 40, 85})', [85, 40, 40]), call('sortDown([]int{7})', [7]), own('sorts')],
    how: [],
    solution: program(['fmt'], `
func sortDown(scores []int) []int {
    for pass := 0; pass < len(scores)-1; pass++ {
        for j := 0; j < len(scores)-1; j++ {
            if scores[j] < scores[j+1] {
                scores[j], scores[j+1] = scores[j+1], scores[j]
            }
        }
    }
    return scores
}

func main() {
    fmt.Println(sortDown([]int{58, 90, 72, 64}))
}
`),
  },
  {
    id: 'check-winner', title: 'The winner',
    ask: 'Read a whole number n, then n names, one on each line: the votes in an election. Print the name with the most votes and its number of votes, in the form: Bola 3. There is always one winner.',
    starter: '',
    tests: [
      io('With Bola, Ada, Bola, Chidi, Bola it prints Bola 3', typed(5, 'Bola', 'Ada', 'Bola', 'Chidi', 'Bola'), 'Bola 3'),
      io('With Ada it prints Ada 1', typed(1, 'Ada'), 'Ada 1'),
      io('With Musa, Ngozi, Ngozi, Musa, Ngozi, Femi it prints Ngozi 3', typed(6, 'Musa', 'Ngozi', 'Ngozi', 'Musa', 'Ngozi', 'Femi'), 'Ngozi 3'),
      io('With Zainab, Ada, Ada, Ada it prints Ada 3', typed(4, 'Zainab', 'Ada', 'Ada', 'Ada'), 'Ada 3'),
    ],
    how: [],
    solution: program(reading, `
func main() {
${readN}    votes := map[string]int{}
    for i := 0; i < n; i++ {
        in.Scan()
        votes[in.Text()]++
    }
    winner, most := "", 0
    for name, count := range votes {
        if count > most {
            winner, most = name, count
        }
    }
    fmt.Println(winner, most)
}
`),
  },
];
