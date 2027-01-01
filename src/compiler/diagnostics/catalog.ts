import type { Diagnostic } from '../shared/types';
import type { Removal } from '../trace/types';

export type Language = 'ur' | 'en';
type Message = Record<Language, string>;

/** Every message, by code (SPEC section 6). `{name}` is filled from the diagnostic's args. */
export const catalog: Readonly<Record<string, Message>> = {
  // Lexer
  E101: { ur: '{text} Jugnu ka hissa nahi hai.', en: '{text} is not part of Jugnu.' },
  E102: {
    ur: 'Ye text band nahi hua. Isi line par aakhri " lagayein.',
    en: 'This text is not closed. Add the closing " on the same line.',
  },
  E103: {
    ur: '{text} sahi number nahi hai. Number ke foran baad harf nahi aa sakta.',
    en: '{text} is not a valid number. A letter cannot come right after a number.',
  },
  E104: {
    ur: '{text} bohat bara number hai. Sab se bara number {max} hai.',
    en: '{text} is too large. The largest number is {max}.',
  },
  E105: {
    ur: 'Ye comment band nahi hua. Aakhir mein */ lagayein.',
    en: 'This comment is not closed. Add */ at the end.',
  },
  E106: {
    ur: '{text} text mein nahi chalta. Sirf \\n, \\t, \\" aur \\\\ chalte hain.',
    en: '{text} is not allowed in text. Only \\n, \\t, \\" and \\\\ are.',
  },

  // Parser
  E201: {
    ur: 'Yahan {expected} hona chahiye tha, lekin {found} mila.',
    en: 'Expected {expected} but found {found}.',
  },
  E202: {
    ur: 'Is cheez mein value nahi rakhi ja sakti. = se pehle variable ya array ka hissa likhein.',
    en: 'A value cannot be stored here. Write a variable or an array element before =.',
  },
  E203: {
    ur: 'Ye akela statement nahi ban sakta, kyun ke is se kuch hota nahi.',
    en: 'This cannot be a statement on its own, because it does nothing.',
  },
  E204: {
    ur: 'Do comparisons ek saath nahi aa sakte. `a < b aur b < c` ki tarah likhein.',
    en: 'Comparisons cannot be chained. Write them like `a < b aur b < c`.',
  },
  E205: {
    ur: 'Function kisi block ke andar nahi ban sakta. Isay bahar likhein.',
    en: 'A function cannot be declared inside a block. Move it outside.',
  },
  E206: {
    ur: 'Code {limit} se zyada levels andar chala gaya. Isay chhote hisson mein likhein.',
    en: 'This code is nested more than {limit} levels deep. Split it into smaller parts.',
  },

  // Semantic analysis
  E301: {
    ur: '{name} naam ka koi variable nahi mila.',
    en: '{name} is not declared.',
  },
  E302: {
    ur: '{name} naam pehle se istemal ho chuka hai.',
    en: '{name} is already declared.',
  },
  E303: {
    ur: 'Yahan {expected} chahiye tha, lekin {found} mila.',
    en: 'This needs {expected} but got {found}.',
  },
  E304: {
    ur: '{operator} in types par nahi chalta: {types}.',
    en: '{operator} does not work on these types: {types}.',
  },
  E305: {
    ur: 'Condition yesno honi chahiye, lekin {found} mila.',
    en: 'A condition must be yesno, but this is {found}.',
  },
  E306: {
    ur: '{name} ko {expected} values chahiye, lekin {found} mili.',
    en: '{name} needs this many values: {expected}. It got {found}.',
  },
  E307: {
    ur: '{name} function nahi hai, is liye isay call nahi kar sakte.',
    en: '{name} is not a function, so it cannot be called.',
  },
  E308: {
    ur: '{name} har raste par value wapas nahi karta. Kahin yelo reh gaya hai.',
    en: '{name} does not return a value on every path. A yelo is missing.',
  },
  E309: {
    ur: 'yelo sirf function ke andar chalta hai.',
    en: 'yelo only works inside a function.',
  },
  E310: {
    ur: '{keyword} sirf loop ke andar chalta hai.',
    en: '{keyword} only works inside a loop.',
  },
  E311: {
    ur: '{name} function ke bahar ka variable hai. Isay parameter ke zariye andar bhejein.',
    en: '{name} is declared outside this function. Pass it in as a parameter.',
  },
  E312: {
    ur: '{name} koi value wapas nahi karta, is liye yahan istemal nahi ho sakta.',
    en: '{name} does not return a value, so it cannot be used here.',
  },
  E313: {
    ur: 'Array ki har value ki type ek jaisi honi chahiye: {expected} ke saath {found} mila.',
    en: 'Every value in an array must have the same type: found {found} with {expected}.',
  },
  E314: {
    ur: '{from} ko {to} mein nahi badal sakte.',
    en: '{from} cannot be converted to {to}.',
  },
  E315: {
    ur: '{name} function hai, variable nahi. Isay () ke saath call karein.',
    en: '{name} is a function, not a variable. Call it with ().',
  },
  W401: {
    ur: '{name} kabhi istemal nahi hua.',
    en: '{name} is never used.',
  },
  W402: {
    ur: 'Ye code kabhi nahi chalega.',
    en: 'This code can never run.',
  },

  // While running
  E501: { ur: 'Zero se divide nahi kar sakte.', en: 'Cannot divide by zero.' },
  E502: {
    ur: 'Array mein {index} number ki jagah nahi hai. Is ki length {length} hai.',
    en: 'The array has no position {index}. Its length is {length}.',
  },
  E503: {
    ur: 'Array ki length {size} nahi ho sakti.',
    en: 'An array cannot have the length {size}.',
  },
  E504: {
    ur: '{value} number mein nahi aa sakta.',
    en: '{value} does not fit in number.',
  },
  E505: {
    ur: 'Functions ne ek doosre ko {limit} se zyada dafa andar andar call kiya.',
    en: 'Function calls are nested more than {limit} deep.',
  },
  E506: {
    ur: 'Arrays ki memory khatam ho gayi.',
    en: 'The memory for arrays is used up.',
  },
  E507: {
    ur: 'Program bohat der se chal raha tha, is liye rok diya. Loop ki condition dekhein.',
    en: 'The program ran for too long and was stopped. Check your loop conditions.',
  },
  E508: {
    ur: 'Program ne {limit} {unit} se zyada print kiya, is liye rok diya.',
    en: 'The program printed more than {limit} {unit} and was stopped.',
  },
  E509: {
    ur: 'Text bohat bara ho gaya, ya program ne bohat zyada text bana liya.',
    en: 'This text is too big, or the program has made too much text.',
  },
};

/**
 * For E505 with the argument `depth` instead of `limit`. The browser's own call stack was full
 * before the program passed our limit, so the usual sentence would be wrong (SPEC 7.7).
 */
export const browserStackFull: Message = {
  ur: 'Browser ka call stack {depth} calls andar ja kar bhar gaya. Ye program VM par chalayein, wahan zyada jagah hai.',
  en: "The browser's call stack was full at {depth} nested calls. Run this program on the VM, which has more room.",
};

/** Why the optimizer removed an instruction, by the `reason` of a Removal. */
export const removalReasons: Readonly<Record<string, Message>> = {
  'value-used-later': {
    ur: '{name} ki value aage use ho gayi, is liye ye line hata di gayi.',
    en: 'The value of {name} was used later on, so this line was removed.',
  },
  'value-never-used': {
    ur: '{name} ki ye value kahin use nahi hui, is liye ye line hata di gayi.',
    en: 'This value of {name} is never used, so this line was removed.',
  },
  'known-early': {
    ur: 'Is ka jawab compile karte waqt hi nikal aya, is liye ye line hata di gayi.',
    en: 'The answer was worked out while compiling, so this line was removed.',
  },
  'computed-before': {
    ur: 'Yehi hisaab pehle ho chuka tha, is liye ye line hata di gayi.',
    en: 'The same thing had already been computed, so this line was removed.',
  },
  'already-there': {
    ur: '{name} mein ye value pehle se thi, is liye ye line hata di gayi.',
    en: '{name} already had this value, so this line was removed.',
  },
  'written-directly': {
    ur: 'Natija ab seedha {name} mein jata hai, is liye ye copy hata di gayi.',
    en: 'The result now goes straight into {name}, so this copy was removed.',
  },
  'never-runs': {
    ur: 'Program is line tak kabhi nahi pahunchta, is liye ye hata di gayi.',
    en: 'The program never gets to this line, so it was removed.',
  },
  'jump-not-needed': {
    ur: 'Program ab yahan se nahi guzarta, is liye ye jump hata diya gaya.',
    en: 'The program no longer passes through here, so this jump was removed.',
  },
};

// Arguments that name part of the language instead of quoting the user's code.
// No token can look like `<eof>`, so these never clash with something the user typed.
const terms: Readonly<Record<string, Message>> = {
  '<expression>': { ur: 'koi value', en: 'a value' },
  '<statement>': { ur: 'koi statement', en: 'a statement' },
  '<name>': { ur: 'koi naam', en: 'a name' },
  '<type>': { ur: 'koi type', en: 'a type' },
  '<eof>': { ur: 'program ka end', en: 'the end of the program' },
  '<basetype>': { ur: 'number, decimal, text ya yesno', en: 'number, decimal, text or yesno' },
  '<array>': { ur: 'koi array', en: 'an array' },
  '<lines>': { ur: 'lines', en: 'lines' },
  '<characters>': { ur: 'characters', en: 'characters' },
};

const suggestionText: Message = {
  ur: ' Kya aap {name} likhna chahte thay?',
  en: ' Did you mean {name}?',
};

export function formatDiagnostic(diagnostic: Diagnostic, language: Language): string {
  const { code, args, span, suggestion } = diagnostic;
  if (!Object.hasOwn(catalog, code)) throw new Error(`${code} is not in the catalog`);

  const message = code === 'E505' && Object.hasOwn(args, 'depth') ? browserStackFull : catalog[code];
  const text = fill(message[language], args, language, code);
  const hint =
    suggestion === undefined
      ? ''
      : fill(suggestionText[language], { name: suggestion }, language, code);
  return `Line ${span.line}: ${text}${hint}`;
}

export function formatRemoval({ reason, args }: Removal, language: Language): string {
  if (!Object.hasOwn(removalReasons, reason)) throw new Error(`${reason} is not in the catalog`);
  return fill(removalReasons[reason][language], args, language, reason);
}

function fill(
  template: string,
  args: Record<string, string>,
  language: Language,
  code: string,
): string {
  return template.replace(/\{(\w+)\}/g, (_match, name: string) => {
    if (!Object.hasOwn(args, name)) throw new Error(`${code} needs the argument "${name}"`);
    const value = args[name];
    return Object.hasOwn(terms, value) ? terms[value][language] : `\`${value}\``;
  });
}
