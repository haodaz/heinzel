// Files pasted (Ctrl/Cmd+V) or dropped into the desk: taken from the clipboard or the drop, a screenshot named
// 截图-HHMMSS.png. The same attachment rules (lib/attachments.ts) decide what may be sent.

const IMAGE_EXTENSIONS: Readonly<Record<string, string>> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

/** The subset of DataTransfer read here (clipboardData of a paste, dataTransfer of a drag). */
export interface TransferLike {
  readonly files?: ArrayLike<File> | null;
  readonly items?: ArrayLike<{ kind: string; getAsFile(): File | null }> | null;
  readonly types?: ArrayLike<string> | null;
  getData?(format: string): string;
}

/** The name a pasted screenshot gets: 截图-HHMMSS.png, in local time. */
export function screenshotName(at: Date, extension = "png"): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `截图-${two(at.getHours())}${two(at.getMinutes())}${two(at.getSeconds())}.${extension}`;
}

/** A clipboard image without a real name of its own ("image.png" from a screenshot tool, or none). */
function isUnnamedImage(file: File): boolean {
  return file.type.startsWith("image/") && (file.name.trim() === "" || /^image\.\w+$/i.test(file.name.trim()));
}

/** Whether the drag or paste carries files (text alone stays text). */
export function carriesFiles(transfer: TransferLike | null | undefined): boolean {
  if (!transfer) return false;
  if (transfer.files && transfer.files.length > 0) return true;
  if (transfer.items && Array.from(transfer.items).some((item) => item.kind === "file")) return true;
  return transfer.types ? Array.from(transfer.types).includes("Files") : false;
}

/**
 * The files in a paste or drop; unnamed clipboard images are renamed 截图-HHMMSS.png (-2, -3 … when several are
 * pasted in the same second).
 */
export function filesFromTransfer(transfer: TransferLike | null | undefined, now: Date = new Date()): File[] {
  let unnamed = 0;
  return rawFiles(transfer).map((file) => {
    if (!isUnnamedImage(file)) return file;
    unnamed += 1;
    const extension = IMAGE_EXTENSIONS[file.type] ?? "png";
    const base = screenshotName(now, extension);
    const name = unnamed === 1 ? base : base.replace(`.${extension}`, `-${unnamed}.${extension}`);
    return new File([file], name, { type: file.type, lastModified: file.lastModified });
  });
}

/** The files as the browser hands them over (from `files`, else from the file items). */
function rawFiles(transfer: TransferLike | null | undefined): File[] {
  if (!transfer) return [];
  const files = transfer.files ? Array.from(transfer.files) : [];
  if (files.length > 0 || !transfer.items) return files;
  return Array.from(transfer.items)
    .filter((item) => item.kind === "file")
    .map((item) => item.getAsFile())
    .filter((file): file is File => file !== null);
}

/**
 * The files a paste attaches. Text stays text: when the clipboard also holds text and its only files are unnamed
 * images (Word or Excel put a picture of the copied cells beside the text), nothing is attached.
 */
export function filesFromPaste(clipboard: TransferLike | null | undefined, now: Date = new Date()): File[] {
  const raw = rawFiles(clipboard);
  if (raw.length === 0) return [];
  const text = clipboard?.getData?.("text/plain") ?? "";
  if (text.trim() !== "" && raw.every(isUnnamedImage)) return [];
  return filesFromTransfer(clipboard, now);
}
