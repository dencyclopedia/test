// English number words. Integers up to 999 trillion, ordinals, years, digit strings.

const ONES = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const TENS = [
  "",
  "",
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
];
const SCALES = ["", "thousand", "million", "billion", "trillion"];

function below1000(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const r = n % 100;
  if (h) parts.push(`${ONES[h]} hundred`);
  if (r)
    parts.push(
      r < 20
        ? ONES[r]!
        : TENS[Math.floor(r / 10)]! + (r % 10 ? `-${ONES[r % 10]}` : ""),
    );
  return parts.join(" ");
}

/** 1234 -> "one thousand two hundred thirty-four". Negative numbers get "minus". */
export function intToWords(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (n < 0) return `minus ${intToWords(-n)}`;
  n = Math.floor(n);
  if (n === 0) return "zero";
  const groups: string[] = [];
  let scale = 0;
  while (n > 0 && scale < SCALES.length) {
    const g = n % 1000;
    if (g)
      groups.unshift(
        `${below1000(g)}${SCALES[scale] ? ` ${SCALES[scale]}` : ""}`,
      );
    n = Math.floor(n / 1000);
    scale++;
  }
  return groups.join(" ");
}

const ORD_SPECIAL: Record<string, string> = {
  one: "first",
  two: "second",
  three: "third",
  five: "fifth",
  eight: "eighth",
  nine: "ninth",
  twelve: "twelfth",
};

/** 21 -> "twenty-first". */
export function intToOrdinal(n: number): string {
  const words = intToWords(n);
  const m = /^(.*?)([a-z]+)$/.exec(words)!; // keeps "... twenty-" prefix intact
  const last = m[2]!;
  const prefix = m[1]!;
  const ord =
    ORD_SPECIAL[last] ??
    (last.endsWith("y") ? `${last.slice(0, -1)}ieth` : `${last}th`);
  return prefix + ord;
}

/** "3.14" -> "three point one four"; integer part uses intToWords. */
export function decimalToWords(s: string): string {
  const [int, frac] = s.split(".");
  const intWords = intToWords(Number(int));
  if (frac === undefined) return intWords;
  return `${intWords} point ${[...frac].map((d) => ONES[Number(d)]).join(" ")}`;
}

/** Read a digit string one digit at a time ("007" -> "zero zero seven"). */
export function digitsToWords(s: string): string {
  return [...s].map((d) => (/\d/.test(d) ? ONES[Number(d)] : d)).join(" ");
}

/** 1999 -> "nineteen ninety-nine", 2005 -> "two thousand five", 2026 -> "twenty twenty-six". */
export function yearToWords(y: number): string {
  if (y < 1000 || y > 2099) return intToWords(y);
  if (y % 1000 === 0) return intToWords(y);
  if (y >= 2000 && y < 2010) return `two thousand ${ONES[y - 2000]}`;
  const hi = Math.floor(y / 100);
  const lo = y % 100;
  const hiW = intToWords(hi);
  if (lo === 0) return `${hiW} hundred`;
  if (lo < 10) return `${hiW} oh ${ONES[lo]}`;
  return `${hiW} ${intToWords(lo)}`;
}
