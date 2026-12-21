// Small pixel icons, 12 × 12, drawn once here and used twice: as crisp SVG in the UI (panel headers, the profile
// menu, buttons) and painted onto the wooden zone plaques in the 3D workshop (lib/world3d/plaques.ts). One letter per
// pixel; "." is transparent. Pure data, so tested (every row 12 wide, every letter in the palette).

export const ICON_SIZE = 12;

/** The colours the letters stand for: outline, cream, paper, gold, brown, copper, red, blues, green, steels, wood. */
export const ICON_PALETTE: Readonly<Record<string, string>> = {
  k: "#2a1a0e",
  w: "#f6e7c8",
  p: "#fffaf0",
  g: "#e2b04a",
  G: "#8a5a1c",
  c: "#af7539",
  r: "#d9553b",
  b: "#8fd0ee",
  B: "#3d6f9e",
  n: "#6fae5a",
  N: "#3f7a3a",
  s: "#b9c2c9",
  S: "#6b747b",
  m: "#c9935a",
  v: "#b58ce0",
};

/** A round gear (8 teeth, a hole), worked out pixel by pixel so it stays symmetric. */
function gear(): string[] {
  const rows: string[] = [];
  const inside = (x: number, y: number) => {
    const dx = x - 5.5;
    const dy = y - 5.5;
    const r = Math.hypot(dx, dy);
    const tooth = Math.cos(Math.atan2(dy, dx) * 6) > 0.1;
    return r >= 1.5 && r <= (tooth ? 6 : 4.3);
  };
  const outerEdge = (x: number, y: number) =>
    [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ].some(([nx, ny]) => !inside(nx, ny) && Math.hypot(nx - 5.5, ny - 5.5) > 3);
  for (let y = 0; y < ICON_SIZE; y++) {
    let row = "";
    for (let x = 0; x < ICON_SIZE; x++) {
      if (!inside(x, y)) {
        row += ".";
        continue;
      }
      if (outerEdge(x, y)) row += "k";
      else row += x + y < 11 ? "s" : "S";
    }
    rows.push(row);
  }
  return rows;
}

export const PIXEL_ICONS = {
  quill: [
    "..........kk",
    ".........kwk",
    "........kwpk",
    ".......kwpk.",
    "......kwpk..",
    ".....kwpk...",
    "....kwpk....",
    "...kwpk.....",
    "...kgk......",
    "..kgk.......",
    ".kGk........",
    ".kk.........",
  ],
  magnifier: [
    "...kkkk.....",
    "..kbbbbk....",
    ".kbpbbbbk...",
    ".kbpbbbbk...",
    ".kbbbbbbk...",
    ".kbbbbbbk...",
    "..kbbbbk....",
    "...kkkkGk...",
    ".......kGk..",
    "........kGk.",
    ".........kGk",
    "..........k.",
  ],
  gear: gear(),
  envelope: [
    "............",
    "kkkkkkkkkkkk",
    "kwkwwwwwwkwk",
    "kwwkwwwwkwwk",
    "kwwwkwwkwwwk",
    "kwwwwkkwwwwk",
    "kwwwwrrwwwwk",
    "kwwwwwwwwwwk",
    "kwwwwwwwwwwk",
    "kwwwwwwwwwwk",
    "kkkkkkkkkkkk",
    "............",
  ],
  chart: [
    "............",
    "k...........",
    "k........kk.",
    "k........gg.",
    "k.....kk.gg.",
    "k.....nn.gg.",
    "k..kk.nn.gg.",
    "k..bb.nn.gg.",
    "k..bb.nn.gg.",
    "k..bb.nn.gg.",
    "kkkkkkkkkkkk",
    "............",
  ],
  teapot: [
    "............",
    ".....kk.....",
    "....kggk....",
    "...kkkkkk...",
    "k.kcccccck..",
    "kkcwcccccckk",
    ".kcwccccck.k",
    ".kccccccck.k",
    "..kcccccckk.",
    "..kcccccck..",
    "...kkkkkk...",
    "............",
  ],
  bed: [
    "............",
    "k...........",
    "k...........",
    "k.kkk.......",
    "kkpppk......",
    "kkppkkkkkkkk",
    "kkkkrbrbrbrk",
    "kkbrbrbrbrbk",
    "kkkkkkkkkkkk",
    "kmmmmmmmmmmk",
    "kk........kk",
    "............",
  ],
  board: [
    "............",
    "kkkkkkkkkkkk",
    "kmrmmmmmmgmk",
    "kmppmmmmppmk",
    "kmppmmgmppmk",
    "kmmmmmppmmmk",
    "kmrmmmppmmmk",
    "kmppmmmmmrmk",
    "kmppmmmmmppk",
    "kmmmmmmmmppk",
    "kkkkkkkkkkkk",
    "............",
  ],
  bell: [
    ".....kk.....",
    "....kggk....",
    "...kggggk...",
    "..kgwgggGk..",
    "..kgwgggGk..",
    "..kgwgggGk..",
    ".kgwggggGGk.",
    ".kggggggGGk.",
    "kkkkkkkkkkkk",
    ".....kk.....",
    "....kGGk....",
    ".....kk.....",
  ],
  person: [
    "....kkkk....",
    "...kmmmmk...",
    "...kmkmkk...",
    "...kmmmmk...",
    "....kmmk....",
    "..kkkkkkkk..",
    ".kcccccccck.",
    ".kccgcccgck.",
    ".kcccccccck.",
    ".kcccccccck.",
    ".kkkkkkkkkk.",
    "............",
  ],
  trophy: [
    "............",
    ".kkkkkkkkkk.",
    "kkgggggggGkk",
    "kgkgwggggkGk",
    "kgkgwggggkGk",
    ".kkgwgggGkk.",
    "...kggggk...",
    "....kggk....",
    ".....kk.....",
    "....kGGk....",
    "...kkkkkk...",
    "...kGGGGk...",
  ],
  globe: [
    "...kkkkkk...",
    "..kbbnnbbk..",
    ".kbnnnbbbbk.",
    "kbbnnbbbnnbk",
    "kbbbnbbnnnbk",
    "kbbbbbbnnbbk",
    "kbnnbbbbbbbk",
    "kbnnnbbbbnbk",
    ".kbnnbbbnnk.",
    "..kbbbbbbk..",
    "...kkkkkk...",
    "............",
  ],
  scroll: [
    "............",
    ".kkkkkkkkkk.",
    "kmmkppppppk.",
    "kmmkpkkkkpk.",
    ".kkkppppppk.",
    "...kpkkkkpk.",
    "...kppppppk.",
    "...kpkkkppk.",
    "...kppppppkk",
    "...kppppppkm",
    "...kkkkkkkkk",
    "............",
  ],
  lock: [
    "............",
    "....kkkk....",
    "...kssssk...",
    "..ks.kk.sk..",
    "..ks.kk.sk..",
    ".kkkkkkkkkk.",
    ".kggggggggk.",
    ".kgggkkgggk.",
    ".kgggkkgggk.",
    ".kGGGGGGGGk.",
    ".kkkkkkkkkk.",
    "............",
  ],
  star: [
    ".....kk.....",
    ".....kgk....",
    "....kggk....",
    "kkkkkggkkkkk",
    "kgggwgggggGk",
    ".kgggggggGk.",
    "..kggggggk..",
    "..kgggGggk..",
    ".kggGkkGggk.",
    ".kgGk..kGgk.",
    "kGk......kGk",
    "kk........kk",
  ],
  door: [
    "...kkkkkk...",
    "..kmmmmmmk..",
    ".kmmcmmcmmk.",
    ".kmmcmmcmmk.",
    ".kmmcmmcmmk.",
    ".kmmmmmmmmk.",
    ".kmmcmmcmgk.",
    ".kmmcmmcmmk.",
    ".kmmcmmcmmk.",
    ".kmmmmmmmmk.",
    "kkkkkkkkkkkk",
    "............",
  ],
  chat: [
    "............",
    ".kkkkkkkkkk.",
    "kwwwwwwwwwwk",
    "kwkkwkkkwwwk",
    "kwwwwwwwwwwk",
    "kwkkkwkkkwwk",
    "kwwwwwwwwwwk",
    ".kkkwwkkkkk.",
    "...kwk......",
    "...kk.......",
    "............",
    "............",
  ],
  heart: [
    "............",
    ".kkk...kkk..",
    "krrrk.krrrk.",
    "krwrrkrrrrk.",
    "krwrrrrrrrk.",
    "krrrrrrrrrk.",
    ".krrrrrrrk..",
    "..krrrrrk...",
    "...krrrk....",
    "....krk.....",
    ".....k......",
    "............",
  ],
  sparkle: [
    ".....k......",
    ".....k......",
    "....kgk.....",
    "....kgk.....",
    "kkkkgwgkkkk.",
    "....kgk.....",
    "....kgk.....",
    ".....k...k..",
    ".....k..kgk.",
    ".......kgwgk",
    "........kgk.",
    ".........k..",
  ],
  book: [
    "............",
    "............",
    "kkkkk..kkkkk",
    "kwwwwkkwwwwk",
    "kwkkwkkwkkwk",
    "kwwwwkkwwwwk",
    "kwkkwkkwkkwk",
    "kwwwwkkwwwwk",
    "kwkkwkkwkkwk",
    "kwwwwkkwwwwk",
    "kkkkkkkkkkkk",
    "....kkkk....",
  ],
  arrow: [
    "............",
    "............",
    "......k.....",
    "......kk....",
    "......kwk...",
    "kkkkkkkwwk..",
    "kwwwwwwwwwk.",
    "kkkkkkkwwk..",
    "......kwk...",
    "......kk....",
    "......k.....",
    "............",
  ],
} as const satisfies Record<string, readonly string[]>;

export type PixelIconName = keyof typeof PIXEL_ICONS;

/** The icon's filled pixels as [x, y, colour] (for SVG rects or a canvas). */
export function iconPixels(name: PixelIconName): [number, number, string][] {
  const pixels: [number, number, string][] = [];
  PIXEL_ICONS[name].forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const colour = ICON_PALETTE[row[x]];
      if (colour) pixels.push([x, y, colour]);
    }
  });
  return pixels;
}

/** Paints an icon onto a 2D canvas at (left, top), `scale` canvas pixels per icon pixel. */
export function paintIcon(
  context: Pick<CanvasRenderingContext2D, "fillRect" | "fillStyle">,
  name: PixelIconName,
  left: number,
  top: number,
  scale: number,
): void {
  for (const [x, y, colour] of iconPixels(name)) {
    context.fillStyle = colour;
    context.fillRect(left + x * scale, top + y * scale, scale, scale);
  }
}
