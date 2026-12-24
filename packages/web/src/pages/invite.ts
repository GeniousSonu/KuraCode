/** Codes are read out and retyped, so `abcd efgh jkmn` has to work as well as `ABCD-EFGH-JKMN`. */
export const normalizeInvite = (code: string): string => {
  let text = code;
  try {
    text = decodeURIComponent(code);
  } catch {
    // a stray % in a mistyped link
  }
  const letters = text.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return letters.length === 12 ? letters.replace(/(.{4})(?=.)/g, "$1-") : text;
};
