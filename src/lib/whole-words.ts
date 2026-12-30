/** "Push-Ups" stays on one line: a hyphen inside a name no longer allows a break. */
export const wholeWords = (text: string) => text.replace(/(\p{L})-(?=\p{L})/gu, "$1\u2011");
