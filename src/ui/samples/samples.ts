import { texts } from '../language/language';

export interface Sample {
  id: string;
  name: ReturnType<typeof texts<string>>;
  source: string;
}

/** The programs in the top bar. samples.test.ts checks what each of them prints. */
export const SAMPLES: readonly Sample[] = [
  {
    id: 'first',
    name: texts('Pehla program', 'First program'),
    source: `// Variables, hisaab aur bolo
rakho naam = "Jugnu";
rakho umar: number = 3;
rakho wazan = 0.5;

bolo("Salam,", naam);
bolo("Agle saal umar:", umar + 1);
bolo("Do ka wazan:", wazan * 2.0);
`,
  },
  {
    id: 'factorial',
    name: texts('Factorial', 'Factorial'),
    source: `// Factorial ka program
scene factorial(n: number): number {
  agar (n <= 1) { yelo 1; }
  yelo n * factorial(n - 1);
}

rakho x: number = factorial(5);
bolo("Jawab:", x);
`,
  },
  {
    id: 'table',
    name: texts('Pahara', 'Times table'),
    source: `// 7 ka pahara
rakho n = 7;
phirse (rakho i = 1; i <= 10; i = i + 1) {
  bolo(n, "x", i, "=", n * i);
}
`,
  },
  {
    id: 'sorting',
    name: texts('Tarteeb (sorting)', 'Sorting'),
    source: `scene sortKaro(list: number[]) {
  phirse (rakho i = 0; i < kitne(list); i = i + 1) {
    phirse (rakho j = 0; j < kitne(list) - i - 1; j = j + 1) {
      agar (list[j] > list[j + 1]) {
        rakho temp = list[j];
        list[j] = list[j + 1];
        list[j + 1] = temp;
      }
    }
  }
}

rakho numbers = [42, 7, 19, 3];
sortKaro(numbers);
phirse (rakho i = 0; i < kitne(numbers); i = i + 1) {
  bolo(numbers[i]);
}
`,
  },
  {
    id: 'average',
    name: texts('Average', 'Average'),
    source: `rakho marks = [80, 0, 89];
rakho total = 0;
rakho present = 0;

phirse (rakho i = 0; i < kitne(marks); i = i + 1) {
  agar (marks[i] == 0) { chhoro; }
  total = total + marks[i];
  present = present + 1;
}

rakho average = decimal(total) / decimal(present);
bolo("Average:", average);

agar (nhi average < 50.0) {
  bolo("Pass");
} warna {
  bolo("Fail");
}
`,
  },
  {
    id: 'optimizer',
    name: texts('Optimizer ka kamaal', 'What the optimizer does'),
    source: `// Compile karein, phir Optimize mein dekhein ke kya badla.
scene hisaab(a: number, b: number): number {
  rakho jama = a * b + 0;      // + 0 se kuch nahi badalta
  rakho dobara = a * b;        // ye pehle nikal chuka hai
  rakho bekaar = a - b;        // ye kabhi istemal nahi hota
  yelo jama + dobara;
}

rakho debug = galat;
agar (debug) {
  bolo("Ye kabhi nahi chalta");
}
bolo(2 * 10 + 5);
bolo(hisaab(3, 4));
`,
  },
  {
    id: 'spellings',
    name: texts('Alag alag spelling', 'Different spellings'),
    source: `// Har keyword ki kai spellings chalti hain. Tokens mein asal keyword dekhein.
rakkho ginti = 3;
jbtk (ginti > 0) {
  agr (ginti == 2) {
    bol("do");
  } wrna {
    bolo(ginti);
  }
  ginti = ginti - 1;
}
`,
  },
  {
    id: 'mistakes',
    name: texts('Ghaltiyon wala program', 'Program with mistakes'),
    source: `// Is mein ghaltiyan hain. Compile karein aur Problems dekhein.
rakho count = 10;
bolo(cuont);
rakho naam: number = "Ali";
agar (count) {
  bolo("theek");
}
`,
  },
  {
    id: 'runtime',
    name: texts('Chalte hue error', 'Error while running'),
    source: `// Compile ho jata hai, lekin chalte hue ruk jata hai. Step se dekhein kahan.
rakho marks = [70, 85, 90];
rakho total = 0;
phirse (rakho i = 0; i <= kitne(marks); i = i + 1) {
  total = total + marks[i];
  bolo("Ab tak:", total);
}
bolo("Total:", total);
`,
  },
];
