const paths = {
  theory: "M12 6Q7 3 2 5V20Q7 18 12 21Q17 18 22 20V5Q17 3 12 6V21",
  video: "M3 5H21V19H3Z M10 9L15 12L10 15Z",
  practice: "M12 2 A10 10 0 1 0 12.01 2 M16 8L13 13L8 16L11 11Z",
  test: "M8 5H4V22H20V5H16 M8 3H16V7H8Z M8 14L11 17L16 11",
  hours: "M12 2 A10 10 0 1 0 12.01 2 M12 6V12L16 14",
  langs: "M12 2 A10 10 0 1 0 12.01 2 M2 12H22 M12 2Q3 12 12 22Q21 12 12 2",
  progress: "M4 20V14M11 20V9M18 20V4",
  arrow: "M3 12H21M14 5L21 12L14 19",
  down: "M12 3V21M5 14L12 21L19 14",
  menu: "M3 6H21M3 12H21M3 18H21",
};
export function icon(k: keyof typeof paths) {
  return `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
}
export const logo =
  '<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><path fill="white" d="M22 1L4 29Q14 24 22 26Z M25 8L36 28L25 26Z"/><path fill="var(--gold)" d="M1 32Q11 26 21 30T39 30Q31 39 20 35T1 32"/></svg>';
