"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import type { AttachmentProblem } from "@/lib/attachments";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { carriesFiles, filesFromTransfer } from "@/lib/pastedFiles";

/** What to say when chosen, pasted or dropped files are refused. */
export const FILE_PROBLEM_MESSAGES: Record<AttachmentProblem, MessageKey> = {
  too_many: "formFilesTooMany",
  bad_type: "formFilesBadType",
  empty: "formFilesEmpty",
  too_big: "formFilesTooBig",
};

/** A small preview of an image file; the object URL lives as long as the chip. */
function Thumbnail({ file }: Readonly<{ file: File }>) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (typeof URL.createObjectURL !== "function" || ref.current === null) return;
    const url = URL.createObjectURL(file);
    ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  // eslint-disable-next-line @next/next/no-img-element -- a local object URL of a file not yet sent
  return <img ref={ref} className="attach-chip-thumb" alt="" />;
}

interface AttachmentChipsProps {
  files: readonly File[];
  onRemove: (file: File) => void;
  /** The remove button's label, before ": file name". */
  removeLabel: string;
}

/** Files waiting to go with the next message: a thumbnail for images, the name, ✕ to remove. */
export function AttachmentChips({ files, onRemove, removeLabel }: Readonly<AttachmentChipsProps>) {
  if (files.length === 0) return null;
  return (
    <ul className="attach-chips">
      {files.map((file) => (
        <li key={`${file.name}:${file.size}:${file.lastModified}`} className="attach-chip">
          {file.type.startsWith("image/") ? <Thumbnail file={file} /> : <span className="attach-chip-icon" aria-hidden="true">📄</span>}
          <span className="attach-chip-name" title={file.name}>
            {file.name}
          </span>
          <button type="button" className="attach-chip-remove" aria-label={`${removeLabel}: ${file.name}`} onClick={() => onRemove(file)}>
            ✕
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * Dropping files onto an element: `dropping` while files are dragged over it (for the "Drop to attach" highlight),
 * `onFiles` with the dropped files. Drags of text or links are left alone.
 */
export function useFileDrop(onFiles: (files: File[]) => void) {
  const [dropping, setDropping] = useState(false);
  const depth = useRef(0);

  function onDragEnter(event: DragEvent<HTMLElement>) {
    if (!carriesFiles(event.dataTransfer)) return;
    event.preventDefault();
    depth.current += 1;
    setDropping(true);
  }
  function onDragOver(event: DragEvent<HTMLElement>) {
    if (!carriesFiles(event.dataTransfer)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  }
  function onDragLeave(event: DragEvent<HTMLElement>) {
    if (!carriesFiles(event.dataTransfer)) return;
    depth.current = Math.max(0, depth.current - 1);
    if (depth.current === 0) setDropping(false);
  }
  function onDrop(event: DragEvent<HTMLElement>) {
    if (!carriesFiles(event.dataTransfer)) return;
    event.preventDefault();
    depth.current = 0;
    setDropping(false);
    const files = filesFromTransfer(event.dataTransfer);
    if (files.length > 0) onFiles(files);
  }

  return { dropping, dropProps: { onDragEnter, onDragOver, onDragLeave, onDrop } };
}
