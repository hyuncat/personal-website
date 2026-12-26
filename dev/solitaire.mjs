// A complete game for the dev preview and replay tests. Positions are row-major.
export const exampleJumps = `
  26-24 39-25 34-32 31-33 29-31 20-34 44-30 18-20 4-18 17-19
  23-37 20-18 34-32 24-26 15-17 2-16 17-15 46-44 3-17 31-33
  44-30 14-16 33-19 17-15 28-14 14-16 19-17 17-15 15-29 29-31 38-24`
  .trim()
  .split(/\s+/)
  .map((pair) => pair.split('-').map(Number))
