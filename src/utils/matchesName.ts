function normalizeName(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
}

// True if the name contains every word of the query, ignoring case and
// accents. The names spell the Greek eta as "e" with a macron, which is also
// commonly written "i", as in "kentima", so both are found.
export function matchesName(name: string, query: string) {
  const texts = [
    normalizeName(name),
    normalizeName(name.normalize('NFC').replace(/[\u0112\u0113]/g, 'i')),
  ];
  return normalizeName(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => texts.some((text) => text.includes(word)));
}
