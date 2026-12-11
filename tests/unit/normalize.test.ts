import { describe, expect, it } from "vitest";
import { normalize, normalizeEn } from "../../src/core/normalize";
import {
  decimalToWords,
  intToOrdinal,
  intToWords,
  yearToWords,
} from "../../src/core/normalize/numbers";

describe("number words", () => {
  it.each([
    [0, "zero"],
    [7, "seven"],
    [13, "thirteen"],
    [21, "twenty-one"],
    [100, "one hundred"],
    [101, "one hundred one"],
    [1234, "one thousand two hundred thirty-four"],
    [1000000, "one million"],
    [2500300, "two million five hundred thousand three hundred"],
    [-5, "minus five"],
  ])("%s -> %s", (n, w) => expect(intToWords(n)).toBe(w));

  it.each([
    [1, "first"],
    [2, "second"],
    [3, "third"],
    [4, "fourth"],
    [5, "fifth"],
    [8, "eighth"],
    [9, "ninth"],
    [12, "twelfth"],
    [20, "twentieth"],
    [21, "twenty-first"],
    [30, "thirtieth"],
    [100, "one hundredth"],
    [103, "one hundred third"],
  ])("ordinal %s -> %s", (n, w) => expect(intToOrdinal(n)).toBe(w));

  it.each([
    [1999, "nineteen ninety-nine"],
    [2000, "two thousand"],
    [2005, "two thousand five"],
    [2026, "twenty twenty-six"],
    [1905, "nineteen oh five"],
    [1900, "nineteen hundred"],
  ])("year %s -> %s", (y, w) => expect(yearToWords(y)).toBe(w));

  it("reads decimals digit by digit", () =>
    expect(decimalToWords("3.14")).toBe("three point one four"));
});

describe("normalizeEn", () => {
  const cases: [string, string][] = [
    ["I have 3 apples", "I have three apples"],
    [
      "There are 1,234 items",
      "There are one thousand two hundred thirty-four items",
    ],
    ["Pi is 3.14", "Pi is three point one four"],
    ["It is -5 degrees", "It is minus five degrees"],
    ["50% of 200", "fifty percent of two hundred"],
    ["the 1st, 2nd and 23rd", "the first, second and twenty-third"],
    ["It costs $5", "It costs five dollars"],
    ["It costs $1", "It costs one dollar"],
    ["It costs $5.50", "It costs five dollars fifty cents"],
    ["£2 and €1.01", "two pounds and one euro one cent"],
    ["$2.5 million", "two point five million dollars"],
    ["Meet at 3:30 pm", "Meet at three thirty p m"],
    ["Meet at 3:05 AM", "Meet at three oh five a m"],
    ["Meet at 3 pm", "Meet at three p m"],
    [
      "On 2026-12-11 we ship",
      "On December eleventh, twenty twenty-six we ship",
    ],
    [
      "On Dec 11, 2026 we ship",
      "On December eleventh, twenty twenty-six we ship",
    ],
    ["Born on March 3rd", "Born on March third"],
    [
      "In 1999 and since 2005",
      "In nineteen ninety-nine and since two thousand five",
    ],
    [
      "It is 5 km away, 1 km, 12GB",
      "It is five kilometers away, one kilometer, twelve gigabytes",
    ],
    ["Mr. Smith and Dr. Jones", "Mister Smith and Doctor Jones"],
    ["cats vs. dogs", "cats versus dogs"],
    ["fruit, e.g. apples, etc.", "fruit, for example apples, et cetera"],
    ["No. 5 wins", "number five wins"],
    ["Tom & Jerry", "Tom and Jerry"],
    ["Room 007", "Room zero zero seven"],
    [
      "Call 555-1234",
      "Call five hundred fifty-five-one thousand two hundred thirty-four",
    ],
  ];
  it.each(cases)("%s", (input, expected) => {
    // Phone-number style input is a documented gap: it is read as numbers, not digits.
    expect(normalizeEn(input)).toBe(expected);
  });

  it("leaves text without numbers untouched", () => {
    const t = "Nothing to change here, really.";
    expect(normalizeEn(t)).toBe(t);
  });

  it("leaves ambiguous slash dates alone (documented gap)", () => {
    expect(normalizeEn("on 11/12/2026")).toBe(
      "on eleven/twelve/two thousand twenty-six",
    );
  });

  it("only English has rules; other languages pass through", () => {
    expect(normalize("Es kostet 5 Euro", "de")).toBe("Es kostet 5 Euro");
    expect(normalize("It costs $5", "en-GB")).toBe("It costs five dollars");
    expect(normalize("It costs $5")).toBe("It costs five dollars");
  });
});
