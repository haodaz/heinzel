"use client";

import { useEffect, useMemo, useReducer, useRef, useState, type RefObject } from "react";
import { CATALOGUE, PROP_KINDS, type PropKind } from "@/lib/world/catalogue";
import { itemFootprint, layoutToJson, type LayoutItem } from "@/lib/world/furniture";
import { BUILDING_ROOMS } from "@/lib/world/layout";
import { initialPlaceState, placeReducer, selectedItem } from "@/lib/world/placeMode";
import type { Workshop } from "@/lib/world3d/engine";
import { useLanguage } from "../LanguageProvider";

interface PlacePanelProps {
  engine: RefObject<Workshop | null>;
  ready: boolean;
}

/**
 * The owner's place mode (?edit=1): a catalogue to pick from, click the floor to place, drag to move, R to rotate,
 * Delete to remove, and "copy layout JSON" for the room to paste into its layout file. Nothing is saved on the
 * server.
 */
export function PlacePanel({ engine, ready }: Readonly<PlacePanelProps>) {
  const { t, locale } = useLanguage();
  const reducer = useMemo(() => placeReducer(BUILDING_ROOMS), []);
  const [state, dispatch] = useReducer(reducer, BUILDING_ROOMS, initialPlaceState);
  const [room, setRoom] = useState("hall");
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");
  const shown = useRef<Record<string, readonly LayoutItem[]>>({});

  // the floor's pointer events come here instead of walking
  useEffect(() => {
    const workshop = engine.current;
    if (!ready || !workshop) return;
    workshop.setEditMode((pointer) => dispatch(pointer));
    return () => workshop.setEditMode(null);
  }, [engine, ready]);

  // rebuild the rooms whose furniture changed, and outline the selected piece
  useEffect(() => {
    const workshop = engine.current;
    if (!ready || !workshop) return;
    for (const [id, items] of Object.entries(state.layouts)) {
      if (shown.current[id] !== undefined && shown.current[id] !== items) workshop.setRoomLayout(id, items);
      shown.current[id] = items;
    }
    const item = selectedItem(state);
    workshop.setEditSelection(item ? itemFootprint(item) : null);
  }, [engine, ready, state]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName)) return;
      if (event.key === "r" || event.key === "R") dispatch({ type: "rotate" });
      else if (event.key === "Delete" || event.key === "Backspace") dispatch({ type: "remove" });
      else if (event.key === "Escape") {
        dispatch({ type: "tool", kind: null });
        dispatch({ type: "deselect" });
      } else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const selected = selectedItem(state);
  const variants = selected ? (CATALOGUE[selected.kind] as { variants?: readonly string[] }).variants : undefined;
  const json = layoutToJson(state.layouts[room] ?? []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(json);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  }

  return (
    <aside className="place-panel" aria-label={t("editTitle")}>
      <p className="caps">{t("editTitle")}</p>
      <p className="hint">{t("editHint")}</p>
      <label className="place-field">
        <span>{t("editPick")}</span>
        <select
          value={state.tool ?? ""}
          onChange={(event) => dispatch({ type: "tool", kind: (event.target.value || null) as PropKind | null })}
        >
          <option value="">{t("editSelectMove")}</option>
          {PROP_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {CATALOGUE[kind].label[locale]}
            </option>
          ))}
        </select>
      </label>
      {selected && (
        <div className="place-selected">
          <strong>{CATALOGUE[selected.kind].label[locale]}</strong>
          {variants && (
            <select
              aria-label={t("editVariant")}
              value={selected.variant}
              onChange={(event) => dispatch({ type: "variant", variant: event.target.value })}
            >
              {variants.map((variant) => (
                <option key={variant} value={variant}>
                  {variant}
                </option>
              ))}
            </select>
          )}
          <button type="button" className="button button-small" onClick={() => dispatch({ type: "rotate" })}>
            {t("editRotate")}
          </button>
          <button type="button" className="button button-small" onClick={() => dispatch({ type: "remove" })}>
            {t("editRemove")}
          </button>
        </div>
      )}
      <div className="place-copy">
        <select aria-label={t("editRoom")} value={room} onChange={(event) => setRoom(event.target.value)}>
          {Object.keys(state.layouts).map((id) => (
            <option key={id} value={id}>
              {BUILDING_ROOMS.find((candidate) => candidate.id === id)?.label[locale] ?? id}
            </option>
          ))}
        </select>
        <button type="button" className="button button-primary button-small" onClick={() => void copy()}>
          {t("editCopy")}
        </button>
        {copied === "done" && <span role="status">{t("editCopied")}</span>}
      </div>
      {copied === "failed" && <textarea className="textarea place-json" readOnly value={json} aria-label={t("editCopy")} />}
    </aside>
  );
}
