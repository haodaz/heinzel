// The dialogue box's typewriter: how much of a line shows after some time. Counts code points, so an emoji or a
// rare CJK character never shows as half a character.

/** Characters per second: quick, a short line takes about a second. */
export const TYPE_SPEED = 45;

/** The number of characters (code points) in a line. */
export function lineLength(text: string): number {
  return Array.from(text).length;
}

/** The part of `text` shown after `elapsedMs` at `speed` characters per second. */
export function typedText(text: string, elapsedMs: number, speed: number = TYPE_SPEED): string {
  const characters = Array.from(text);
  if (!(elapsedMs > 0) || !(speed > 0)) {
    return "";
  }
  const count = Math.min(characters.length, Math.floor((elapsedMs / 1000) * speed));
  return characters.slice(0, count).join("");
}
