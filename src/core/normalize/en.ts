// English text normalization for synthesis: numbers, dates, times, money, percentages, units
// and common abbreviations (PLAN.md §5.6). Rule-based and deliberately conservative: when a
// pattern is ambiguous (for example 11/12/2026) it is left alone. Known gaps are listed in
// tests/unit/normalize.test.ts.
import {
  decimalToWords,
  digitsToWords,
  intToOrdinal,
  intToWords,
  yearToWords,
} from "./numbers";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const MONTH_ABBR: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  sept: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

const monthIndex = (s: string): number => {
  const k = s.toLowerCase().replace(".", "");
  const full = MONTHS.findIndex((m) => m.toLowerCase() === k);
  return full >= 0 ? full : (MONTH_ABBR[k] ?? -1);
};
const clean = (s: string) => s.replace(/,/g, "");
const MONTH_RE =
  "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";

const CURRENCY: Record<string, [string, string]> = {
  $: ["dollar", "cent"],
  "€": ["euro", "cent"],
  "£": ["pound", "penny"],
};
const plural = (n: number, w: string) =>
  n === 1 ? w : w === "penny" ? "pence" : `${w}s`;

const UNITS: Record<string, [string, string]> = {
  km: ["kilometer", "kilometers"],
  kg: ["kilogram", "kilograms"],
  cm: ["centimeter", "centimeters"],
  mm: ["millimeter", "millimeters"],
  kb: ["kilobyte", "kilobytes"],
  mb: ["megabyte", "megabytes"],
  gb: ["gigabyte", "gigabytes"],
  tb: ["terabyte", "terabytes"],
  hz: ["hertz", "hertz"],
  khz: ["kilohertz", "kilohertz"],
  ms: ["millisecond", "milliseconds"],
  mph: ["mile per hour", "miles per hour"],
};

const ABBREVIATIONS: [RegExp, string][] = [
  [/\bMr\./g, "Mister"],
  [/\bMrs\./g, "Missus"],
  [/\bMs\./g, "Miss"],
  [/\bDr\./g, "Doctor"],
  [/\bProf\./g, "Professor"],
  [/\bJr\./g, "Junior"],
  [/\bSr\./g, "Senior"],
  [/\bvs\.?(?=\s)/gi, "versus"],
  [/\betc\./g, "et cetera"],
  [/\be\.g\./gi, "for example"],
  [/\bi\.e\./gi, "that is"],
  [/\bapprox\./gi, "approximately"],
];

export function normalizeEn(input: string): string {
  // "No. 5" must be handled before digits become words.
  let t = input.replace(/\bNo\.\s?(?=\d)/g, "number ");

  // ISO dates: 2026-12-11 -> December eleventh, twenty twenty-six
  t = t.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m, y, mo, d) => {
    const mi = Number(mo) - 1;
    if (mi < 0 || mi > 11 || Number(d) < 1 || Number(d) > 31) return m;
    return `${MONTHS[mi]} ${intToOrdinal(Number(d))}, ${yearToWords(Number(y))}`;
  });

  // "Dec 11, 2026", "December 11th", "Sept. 3"
  t = t.replace(
    new RegExp(
      `\\b(${MONTH_RE})\\.?\\s(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s(\\d{4}))?\\b`,
      "g",
    ),
    (m, mon, d, y) => {
      const mi = monthIndex(mon);
      if (mi < 0 || Number(d) < 1 || Number(d) > 31) return m;
      return `${MONTHS[mi]} ${intToOrdinal(Number(d))}${y ? `, ${yearToWords(Number(y))}` : ""}`;
    },
  );

  // Money with an optional scale word: $2.5 million, £1,200, $5.50
  t = t.replace(
    /([$€£])(\d[\d,]*(?:\.\d+)?)(\s?(?:thousand|million|billion|trillion))?/g,
    (_m, cur, num, scale) => {
      const [unit, minor] = CURRENCY[cur]!;
      const n = clean(num);
      if (scale) return `${decimalToWords(n)}${scale} ${unit}s`;
      const [whole, cents] = n.split(".");
      const w = Number(whole);
      let out = `${intToWords(w)} ${plural(w, unit)}`;
      if (cents && Number(cents) > 0) {
        const c = Number(cents.padEnd(2, "0").slice(0, 2));
        out += ` ${intToWords(c)} ${plural(c, minor)}`;
      }
      return out;
    },
  );

  // Times: 3:30 pm, 3:05 AM, 3 pm
  t = t.replace(
    /\b(\d{1,2}):(\d{2})\s?([ap])\.?m\.?(?=\W|$)/gi,
    (_m, h, mi, ap) => {
      const minutes = Number(mi);
      const mins =
        minutes === 0
          ? ""
          : minutes < 10
            ? ` oh ${intToWords(minutes)}`
            : ` ${intToWords(minutes)}`;
      return `${intToWords(Number(h))}${mins} ${ap.toLowerCase()} m`;
    },
  );
  t = t.replace(
    /\b(\d{1,2})\s?([ap])\.?m\.?(?=\W|$)/gi,
    (_m, h, ap) => `${intToWords(Number(h))} ${ap.toLowerCase()} m`,
  );

  // Percentages
  t = t.replace(
    /(-?\d[\d,]*(?:\.\d+)?)\s?%/g,
    (_m, n) => `${decimalToWords(clean(n))} percent`,
  );

  // Ordinals: 1st, 22nd, 103rd
  t = t.replace(/\b(\d+)(?:st|nd|rd|th)\b/g, (_m, n) =>
    intToOrdinal(Number(n)),
  );

  // Units after a number: 5 km, 12GB, 100 ms
  t = t.replace(
    /(\d[\d,]*(?:\.\d+)?)\s?(km|kg|cm|mm|kb|mb|gb|tb|khz|hz|ms|mph)\b/gi,
    (_m, n, u) => {
      const [one, many] = UNITS[u.toLowerCase()]!;
      const value = Number(clean(n));
      return `${decimalToWords(clean(n))} ${value === 1 ? one : many}`;
    },
  );

  // Years in context ("in 1999", "since 2005", "of 1850")
  t = t.replace(
    /\b(in|since|until|by|from|of|during|circa|year)\s(1[1-9]\d{2}|20\d{2})\b/gi,
    (_m, p, y) => `${p} ${yearToWords(Number(y))}`,
  );

  // Remaining numbers: signs, thousands separators, decimals; leading zeros are read as digits.
  t = t.replace(
    /(-)?\b(\d[\d,]*(?:\.\d+)?)\b/g,
    (_m, neg, n, offset: number, whole: string) => {
      // A hyphen between two digits (phone numbers, ranges) is not a minus sign.
      const isMinus = neg && !/[\w]/.test(whole[offset - 1] ?? " ");
      const body = clean(n);
      const words = /^0\d/.test(body)
        ? digitsToWords(body)
        : decimalToWords(body);
      return neg ? (isMinus ? `minus ${words}` : `-${words}`) : words;
    },
  );

  for (const [re, rep] of ABBREVIATIONS) t = t.replace(re, rep);
  t = t.replace(/\s&\s/g, " and ");
  return t;
}
