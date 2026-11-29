// Copied from web/src/complabs/python/python.ts; keep the two in step.
// The Python lab's lessons and tasks, and Python's words for its errors
// and values. Marking is the programming labs' own (../code/marking.ts).
// No React here.

import { judge as judgeWith, typed, io, type CodeRun, type CodeTask, type CodeTest, type Lesson, type Problem, type TestResult, type Words } from '../code/marking';

const call = (expr: string, want: unknown): CodeTest => ({ says: `${expr} gives ${JSON.stringify(want)}`, call: expr, want });

// A Python error in plain words, beside Python's own.
export function plain(p: Problem): string {
  const where = p.line ? ` on line ${p.line}` : '';
  const says: Record<string, string> = {
    SyntaxError: 'Python could not read the program: something is misspelt or missing (a colon, a bracket, a quotation mark)',
    IndentationError: 'The spaces at the start of a line are wrong: lines inside an if, a loop or a function are indented by the same amount',
    TabError: 'Tabs and spaces are mixed at the start of a line: use spaces only',
    NameError: 'A name is used that has not been given a value (check its spelling and its capitals)',
    TypeError: 'A value is of the wrong type for what is done with it: a number cannot be joined to text without str(), and text cannot be added to a number without int() or float()',
    ValueError: 'A value could not be converted: int() needs text that is a whole number',
    ZeroDivisionError: 'The program divided by zero',
    IndexError: 'The program asked for an item that is not in the list: the first item is number 0 and the last is one less than the length',
    EOFError: 'The program asked for more input than it was given: put each value on its own line of the Input box',
    RecursionError: 'A function kept calling itself without end',
    RuntimeError: 'The program printed far too much: a loop is probably not stopping',
  };
  return `${says[p.type] ?? 'The program stopped with an error'}${where}. Python says: ${p.type}: ${p.message}`;
}

export const words: Words = {
  plain,
  value: (v) => (v === null ? 'None (nothing)' : JSON.stringify(v)),
  gaveHint: (v) => (v === null ? ' (A function gives nothing back unless it has a return statement: print is not return.)' : ''),
};

// One test's verdict from the run made for it.
export const judge = (t: CodeTest, run: CodeRun | 'timeout'): TestResult => judgeWith(words, t, run);

// The grades used in the lab's tasks.
export const bands = 'A for 70 and above, B for 60 to 69, C for 50 to 59, D for 40 to 49, F below 40';
const table = (n: number) => Array.from({ length: 12 }, (_, i) => `${n} x ${i + 1} = ${n * (i + 1)}`);

export const lessons: readonly Lesson[] = [
  {
    id: 'variables', title: 'Variables and print',
    explains: [
      'A program is a list of instructions carried out one after another, from the top.',
      'A variable is a name for a place in memory that holds a value. The line length = 12 puts 12 in the variable length: the equals sign means "becomes", not "is equal to".',
      'print() shows a value on the screen. Text goes in quotation marks; a variable\'s name does not, or its name would be printed instead of its value.',
    ],
    example: 'name = "Ada"\nage = 15\nprint("My name is", name)\nprint("Next year I will be", age + 1)\n',
    task: {
      id: 'area', title: 'Area of a rectangle',
      ask: 'A rectangle is 12 long and 5 wide. Put those in two variables, work out the area in a third, and print the area.',
      starter: 'length = 12\nwidth = 5\n# work out the area, then print it\n',
      tests: [io('The program prints 60', '', '60')],
      how: ['Area is length times width. Multiply with an asterisk: length * width.', 'Store it: area = length * width', 'Then print(area), without quotation marks.'],
      solution: 'length = 12\nwidth = 5\narea = length * width\nprint(area)\n',
    },
  },
  {
    id: 'input', title: 'Input and output',
    explains: [
      'input() waits for the user to type a line and gives it back as text (a string), even when digits were typed.',
      'int() turns that text into a whole number and float() into a number with a decimal point, so that arithmetic can be done with it. "3" + "4" is "34"; 3 + 4 is 7.',
      'In this lab the Input box holds what would be typed, one value on each line.',
    ],
    example: 'name = input("What is your name? ")\nyear = int(input("In what year were you born? "))\nprint("Hello,", name)\nprint("In 2030 you will be", 2030 - year)\n',
    exampleInput: 'Bola\n2010',
    task: {
      id: 'add', title: 'Add two numbers',
      ask: 'Read two whole numbers, one on each line, and print their sum.',
      starter: 'a = int(input())\n# read the second number, then print the sum\n',
      tests: [io('With 3 and 4 it prints 7', typed(3, 4), '7'), io('With 10 and -2 it prints 8', typed(10, -2), '8'), io('With 250 and 750 it prints 1000', typed(250, 750), '1000')],
      how: ['Each input() takes the next line that is typed.', 'b = int(input()) reads the second number.', 'print(a + b)'],
      solution: 'a = int(input())\nb = int(input())\nprint(a + b)\n',
    },
  },
  {
    id: 'if', title: 'if and else',
    explains: [
      'if makes a decision: the indented lines under it are carried out only when its condition is true. else gives the lines for when it is not.',
      'The condition ends with a colon, and the lines that belong to it are indented by four spaces. The indentation is part of the program.',
      'Comparisons: == equal to, != not equal to, >, <, >=, <=. One equals sign stores; two compare.',
    ],
    example: 'age = int(input("Age: "))\nif age >= 18:\n    print("You may vote")\nelse:\n    print("You may not vote yet")\n',
    exampleInput: '16',
    task: {
      id: 'pass', title: 'Pass or fail',
      ask: 'Read a score. Print Pass if it is 50 or more, and Fail otherwise.',
      starter: 'score = int(input())\n',
      tests: [io('With 50 it prints Pass', '50', 'Pass'), io('With 49 it prints Fail', '49', 'Fail'), io('With 83 it prints Pass', '83', 'Pass'), io('With 0 it prints Fail', '0', 'Fail')],
      how: ['if score >= 50:', 'Under it, indented: print("Pass")', 'Then else: and, indented under it, print("Fail").'],
      solution: 'score = int(input())\nif score >= 50:\n    print("Pass")\nelse:\n    print("Fail")\n',
    },
  },
  {
    id: 'loops', title: 'Loops',
    explains: [
      'A loop repeats lines. for i in range(1, 6): carries out the indented lines five times, with i as 1, 2, 3, 4, 5: range stops before its second number.',
      'while repeats for as long as its condition is true. Something inside the loop must change the condition, or the loop never ends.',
      'To add things up, start a total at 0 before the loop and add to it inside: total = total + i.',
    ],
    example: 'for i in range(1, 6):\n    print(i, "squared is", i * i)\n\ncount = 3\nwhile count > 0:\n    print(count)\n    count = count - 1\nprint("Go!")\n',
    task: {
      id: 'sum-to-n', title: 'Sum of 1 to n',
      ask: 'Read a whole number n. Print the sum of all the whole numbers from 1 to n.',
      starter: 'n = int(input())\ntotal = 0\n',
      tests: [io('With 5 it prints 15', '5', '15'), io('With 10 it prints 55', '10', '55'), io('With 1 it prints 1', '1', '1'), io('With 100 it prints 5050', '100', '5050')],
      how: ['for i in range(1, n + 1): goes from 1 to n; range(1, n) would stop at n - 1.', 'Inside the loop, indented: total = total + i', 'After the loop, not indented: print(total)'],
      solution: 'n = int(input())\ntotal = 0\nfor i in range(1, n + 1):\n    total = total + i\nprint(total)\n',
    },
  },
  {
    id: 'lists', title: 'Lists',
    explains: [
      'A list holds several values under one name: scores = [72, 58, 90]. Each has a position, counted from 0: scores[0] is 72.',
      'len(scores) is how many there are. scores.append(64) adds one at the end.',
      'for s in scores: goes through the list, with s as each value in turn.',
    ],
    example: 'scores = [72, 58, 90]\nscores.append(64)\nprint("There are", len(scores), "scores")\nprint("The first is", scores[0])\nfor s in scores:\n    print(s)\n',
    task: {
      id: 'largest', title: 'The largest in a list',
      ask: 'Read a whole number n, then n numbers, one on each line. Put them in a list and print the largest.',
      starter: 'n = int(input())\nnumbers = []\nfor i in range(n):\n    numbers.append(int(input()))\n# find the largest and print it\n',
      tests: [io('With 3 numbers 4, 9, 2 it prints 9', typed(3, 4, 9, 2), '9'), io('With 4 numbers -5, -2, -9, -3 it prints -2', typed(4, -5, -2, -9, -3), '-2'), io('With 1 number 7 it prints 7', typed(1, 7), '7'), io('With 5 numbers 1, 2, 3, 4, 50 it prints 50', typed(5, 1, 2, 3, 4, 50), '50')],
      how: ['Take the first number as the largest so far: largest = numbers[0]', 'Go through the list. If a number is greater than the largest so far, it becomes the largest so far.', 'After the loop, print(largest). Starting from 0 instead of the first number goes wrong when every number is negative.'],
      solution: 'n = int(input())\nnumbers = []\nfor i in range(n):\n    numbers.append(int(input()))\nlargest = numbers[0]\nfor x in numbers:\n    if x > largest:\n        largest = x\nprint(largest)\n',
    },
  },
  {
    id: 'functions', title: 'Functions',
    explains: [
      'A function is a named set of instructions that can be used again and again. def average(numbers): begins one; the indented lines under it are its body.',
      'What goes in the brackets are its parameters: the values it is given to work on. return hands its answer back to whoever called it.',
      'return is not print. A function that prints its answer shows it on the screen but gives nothing back, so the answer cannot be used in a calculation.',
    ],
    example: 'def square(x):\n    return x * x\n\nprint(square(4))\nprint(square(3) + square(4))\n',
    task: {
      id: 'average', title: 'An average function',
      ask: 'Write a function average(numbers) that returns the average of the numbers in a list.',
      starter: 'def average(numbers):\n    # add the numbers up, then divide by how many there are\n    return 0\n',
      tests: [call('average([2, 4, 6])', 4), call('average([10])', 10), call('average([1, 2])', 1.5), call('average([50, 60, 70, 80])', 65)],
      how: ['Add the numbers with a loop, starting a total at 0.', 'Divide by len(numbers): how many there are.', 'return total / len(numbers)'],
      solution: 'def average(numbers):\n    total = 0\n    for x in numbers:\n        total = total + x\n    return total / len(numbers)\n',
    },
  },
];

const gradeBody = '    if score >= 70:\n        return "A"\n    elif score >= 60:\n        return "B"\n    elif score >= 50:\n        return "C"\n    elif score >= 40:\n        return "D"\n    else:\n        return "F"\n';

// The algorithms the syllabus names, as whole programs.
export const practice: readonly CodeTask[] = [
  {
    id: 'sum-n', title: 'Sum of n numbers',
    ask: 'Read a whole number n, then n numbers, one on each line. Print their sum.',
    starter: 'n = int(input())\n',
    tests: [io('With 3 numbers 4, 5, 6 it prints 15', typed(3, 4, 5, 6), '15'), io('With 1 number 9 it prints 9', typed(1, 9), '9'), io('With 4 numbers 10, -3, 0, 8 it prints 15', typed(4, 10, -3, 0, 8), '15')],
    how: ['Start a total at 0.', 'Loop n times: for i in range(n):', 'Each time, read a number and add it to the total. Print the total after the loop.'],
    solution: 'n = int(input())\ntotal = 0\nfor i in range(n):\n    total = total + int(input())\nprint(total)\n',
  },
  {
    id: 'average-n', title: 'Average of n numbers',
    ask: 'Read a whole number n, then n numbers, one on each line. Print their average.',
    starter: 'n = int(input())\n',
    tests: [io('With 2 numbers 3 and 4 it prints 3.5', typed(2, 3, 4), '3.5'), io('With 4 numbers 50, 60, 70, 80 it prints 65', typed(4, 50, 60, 70, 80), '65'), io('With 1 number 7 it prints 7', typed(1, 7), '7')],
    how: ['Find the sum as before.', 'The average is the sum divided by n. One slash divides: total / n.', 'Python prints 65.0 for a division that comes out whole: that is right.'],
    solution: 'n = int(input())\ntotal = 0\nfor i in range(n):\n    total = total + float(input())\nprint(total / n)\n',
  },
  {
    id: 'largest-3', title: 'Largest of three',
    ask: 'Read three whole numbers, one on each line. Print the largest.',
    starter: 'a = int(input())\nb = int(input())\nc = int(input())\n',
    tests: [io('With 3, 9, 4 it prints 9', typed(3, 9, 4), '9'), io('With 12, 5, 7 it prints 12', typed(12, 5, 7), '12'), io('With 1, 2, 8 it prints 8', typed(1, 2, 8), '8'), io('With 6, 6, 2 it prints 6', typed(6, 6, 2), '6'), io('With -4, -1, -9 it prints -1', typed(-4, -1, -9), '-1')],
    how: ['Take a as the largest so far.', 'If b is greater than the largest so far, b becomes the largest. The same for c.', 'Print the largest.'],
    solution: 'a = int(input())\nb = int(input())\nc = int(input())\nlargest = a\nif b > largest:\n    largest = b\nif c > largest:\n    largest = c\nprint(largest)\n',
  },
  {
    id: 'grade', title: 'Grade a score',
    ask: `Read a score. Print its grade: ${bands}.`,
    starter: 'score = int(input())\n',
    tests: [io('With 70 it prints A', '70', 'A'), io('With 69 it prints B', '69', 'B'), io('With 60 it prints B', '60', 'B'), io('With 55 it prints C', '55', 'C'), io('With 40 it prints D', '40', 'D'), io('With 39 it prints F', '39', 'F'), io('With 100 it prints A', '100', 'A')],
    how: ['Test the highest band first: if score >= 70:', 'elif (else if) tries the next test only when those above it were false: elif score >= 60:', 'Finish with else: for everything below 40.'],
    solution: 'score = int(input())\nif score >= 70:\n    print("A")\nelif score >= 60:\n    print("B")\nelif score >= 50:\n    print("C")\nelif score >= 40:\n    print("D")\nelse:\n    print("F")\n',
  },
  {
    id: 'times-table', title: 'A times table',
    ask: 'Read a whole number n. Print its times table from 1 to 12, each line in the form: 7 x 1 = 7',
    starter: 'n = int(input())\n',
    tests: [io('With 7 it prints the 7 times table, 7 x 1 = 7 to 7 x 12 = 84', '7', ...table(7)), io('With 12 it prints the 12 times table', '12', ...table(12))],
    how: ['for i in range(1, 13): goes from 1 to 12.', 'print takes several things and puts a space between them: print(n, "x", i, "=", n * i)'],
    solution: 'n = int(input())\nfor i in range(1, 13):\n    print(n, "x", i, "=", n * i)\n',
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
    solution: 'n = int(input())\ncount = 0\nfor i in range(n):\n    if int(input()) >= 50:\n        count = count + 1\nprint(count)\n',
  },
  {
    id: 'check-evens', title: 'Sum of the even numbers',
    ask: 'Read a whole number n. Print the sum of the even numbers from 1 to n.',
    starter: '',
    tests: [io('With 10 it prints 30', '10', '30'), io('With 7 it prints 12', '7', '12'), io('With 1 it prints 0', '1', '0'), io('With 2 it prints 2', '2', '2'), io('With 100 it prints 2550', '100', '2550')],
    how: [],
    solution: 'n = int(input())\ntotal = 0\nfor i in range(2, n + 1, 2):\n    total = total + i\nprint(total)\n',
  },
  {
    id: 'check-grade', title: 'A grading function',
    ask: `Write a function grade(score) that returns the grade of a score as a letter: ${bands}.`,
    starter: '',
    tests: [call('grade(70)', 'A'), call('grade(69)', 'B'), call('grade(60)', 'B'), call('grade(59)', 'C'), call('grade(45)', 'D'), call('grade(39)', 'F'), call('grade(0)', 'F'), call('grade(100)', 'A')],
    how: [],
    solution: `def grade(score):\n${gradeBody}`,
  },
];
