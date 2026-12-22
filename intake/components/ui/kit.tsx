"use client";

// The Merry Shipmas visual language, once: framed panels (icon + title header, collapse chevron, brass frame with
// corner rivets, string lights), illustrated scene cards, the big orange button with its square arrow badge, list
// cards (initials, @name, chips, a coloured status dot, expanding to the full text and a reply box), and the full
// page frame with a painted header strip. Every page and panel builds on these.

import { useId, useState, type CSSProperties, type FormEvent, type MouseEventHandler, type ReactNode } from "react";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { iconPixels, type PixelIconName } from "@/lib/ui/pixelIcons";
import { sceneStyle, type SceneName } from "@/lib/ui/scenes";
import { useLanguage } from "../LanguageProvider";

/** A 12 × 12 pixel icon as crisp SVG. Decorative unless it has a label. */
export function PixelIcon({ name, size = 20, label, className }: Readonly<{ name: PixelIconName; size?: number; label?: string; className?: string }>) {
  return (
    <svg
      className={`pixel-icon${className ? ` ${className}` : ""}`}
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {iconPixels(name).map(([x, y, colour]) => (
        <rect key={`${x}:${y}`} x={x} y={y} width={1} height={1} fill={colour} />
      ))}
    </svg>
  );
}

/** A thin row of coloured string-light dots, for a panel header. */
export function StringLights({ count = 7 }: Readonly<{ count?: number }>) {
  return (
    <span className="mp-lights" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={`mp-light mp-light-${i % 4}`} />
      ))}
    </span>
  );
}

interface PanelProps {
  icon: PixelIconName;
  title: string;
  /** A row of string lights in the header. */
  lights?: boolean;
  /** A small chevron folds the body away. */
  collapsible?: boolean;
  defaultOpen?: boolean;
  /** Small things at the right of the header (a count, a link). */
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** A framed panel: brass frame with rivets and a bevel, a header row with icon, title, lights and a chevron. */
export function Panel({ icon, title, lights = false, collapsible = false, defaultOpen = true, actions, className, children }: Readonly<PanelProps>) {
  const { t } = useLanguage();
  const id = useId();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`mp-panel${className ? ` ${className}` : ""}`} aria-labelledby={`${id}-title`}>
      <header className="mp-panel-head">
        <PixelIcon name={icon} size={22} />
        <h2 id={`${id}-title`} className="mp-panel-title">
          {title}
        </h2>
        {lights && <StringLights />}
        <span className="mp-panel-actions">{actions}</span>
        {collapsible && (
          <button
            type="button"
            className="mp-chevron"
            aria-expanded={open}
            aria-controls={`${id}-body`}
            aria-label={`${t(open ? "uiCollapse" : "uiExpand")}: ${title}`}
            onClick={() => setOpen((value) => !value)}
          >
            <span aria-hidden="true">{open ? "▾" : "▸"}</span>
          </button>
        )}
      </header>
      <div id={`${id}-body`} className="mp-panel-body" hidden={!open}>
        {children}
      </div>
    </section>
  );
}

interface SceneCardProps {
  scene: SceneName;
  icon: PixelIconName;
  label: string;
  sub?: string;
  href?: string;
  onClick?: () => void;
  /** A count badge in the corner. */
  badge?: number;
  className?: string;
}

/** An illustrated card: a crop of the painted workshop, a dark gradient, a centred icon and label. */
export function SceneCard({ scene, icon, label, sub, href, onClick, badge, className }: Readonly<SceneCardProps>) {
  const body = (
    <>
      <span className="mp-scene-shade" aria-hidden="true" />
      <span className="mp-scene-label">
        <PixelIcon name={icon} size={28} />
        <strong>{label}</strong>
        {sub && <span className="mp-scene-sub">{sub}</span>}
      </span>
      {badge !== undefined && badge > 0 && <span className="mp-scene-badge">{badge}</span>}
    </>
  );
  const classes = `mp-scene${className ? ` ${className}` : ""}`;
  if (href) {
    return (
      <a className={classes} href={href} style={sceneStyle(scene)}>
        {body}
      </a>
    );
  }
  return (
    <button type="button" className={classes} style={sceneStyle(scene)} onClick={onClick}>
      {body}
    </button>
  );
}

/** A painted strip on its own (the top of a page or a panel). */
export function SceneStrip({ scene, className, children }: Readonly<{ scene: SceneName; className?: string; children?: ReactNode }>) {
  return (
    <div className={`mp-strip${className ? ` ${className}` : ""}`} style={sceneStyle(scene)}>
      <span className="mp-scene-shade" aria-hidden="true" />
      {children && <div className="mp-strip-content">{children}</div>}
    </div>
  );
}

type Tone = "orange" | "gold" | "teal";

interface CtaProps {
  children: ReactNode;
  href?: string;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  tone?: Tone;
  type?: "button" | "submit";
  disabled?: boolean;
  wide?: boolean;
  small?: boolean;
  /** No arrow badge (a secondary action). */
  plain?: boolean;
  className?: string;
  ariaLabel?: string;
  /** A link that opens in a new tab (another site). */
  external?: boolean;
}

/** The big primary button: orange (gold, teal for profile actions) with a small square arrow badge on the right. */
export function CtaButton({ children, href, onClick, tone = "orange", type = "button", disabled, wide, small, plain, className, ariaLabel, external }: Readonly<CtaProps>) {
  const classes = ["mp-cta", `mp-cta-${tone}`, wide ? "is-wide" : "", small ? "is-small" : "", className ?? ""].filter(Boolean).join(" ");
  const inner = (
    <>
      <span className="mp-cta-text">{children}</span>
      {!plain && (
        <span className="mp-cta-badge" aria-hidden="true">
          <PixelIcon name="arrow" size={small ? 12 : 14} />
        </span>
      )}
    </>
  );
  if (href) {
    return (
      <a className={classes} href={href} aria-label={ariaLabel} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
        {inner}
      </a>
    );
  }
  return (
    <button type={type} className={classes} onClick={onClick} disabled={disabled} aria-label={ariaLabel}>
      {inner}
    </button>
  );
}

const AVATAR_TINTS = ["#c9663a", "#3f8f84", "#8a64c4", "#c0913a", "#4f7fbf", "#b85578", "#5f9a4a"];

/** The initials of a name: the first character for Chinese names, two letters otherwise. */
export function initialsOf(name: string): string {
  const clean = name.trim().replace(/^@/, "");
  if (clean === "") return "?";
  const first = clean.codePointAt(0) ?? 63;
  if (first > 0x2e80) return String.fromCodePoint(first);
  const words = clean.split(/[\s._-]+/).filter(Boolean);
  const letters = words.length > 1 ? `${words[0][0]}${words[1][0]}` : clean.slice(0, 2);
  return letters.toUpperCase();
}

/** A stable colour for a name. */
export function tintOf(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 9973;
  return AVATAR_TINTS[hash % AVATAR_TINTS.length];
}

export function Initials({ name, size = 36 }: Readonly<{ name: string; size?: number }>) {
  return (
    <span className="mp-initials" style={{ "--tint": tintOf(name), width: size, height: size } as CSSProperties} aria-hidden="true">
      {initialsOf(name)}
    </span>
  );
}

export type DotTone = "open" | "progress" | "check" | "waiting" | "done" | "failed" | "info";

/** A coloured status dot with its word ("● 未解决"). */
export function StatusDot({ tone, label }: Readonly<{ tone: DotTone; label: string }>) {
  return (
    <span className={`mp-dot mp-dot-${tone}`}>
      <span aria-hidden="true">● </span>
      {label}
    </span>
  );
}

export function Chip({ children, tone }: Readonly<{ children: ReactNode; tone?: string }>) {
  return <span className={`mp-chip${tone ? ` mp-chip-${tone}` : ""}`}>{children}</span>;
}

interface ListCardProps {
  /** Whose it is: shown as initials and @name. */
  name: string;
  title: string;
  /** Small chips after the name (number, time, product). */
  chips?: ReactNode;
  status?: { tone: DotTone; label: string };
  /** Shown when the card is open: the full text, the thread, a reply box. */
  children?: ReactNode;
  open?: boolean;
  onToggle?: () => void;
  /** Turns the card into a link (to its detail page) instead of expanding in place. */
  href?: string;
  selected?: boolean;
  className?: string;
}

/** A dark list card: initials, @name, chips, title and a status dot; opens in place or links to its detail. */
export function ListCard({ name, title, chips, status, children, open, onToggle, href, selected, className }: Readonly<ListCardProps>) {
  const [ownOpen, setOwnOpen] = useState(false);
  const isOpen = open ?? ownOpen;
  const toggle = onToggle ?? (() => setOwnOpen((value) => !value));
  const head = (
    <>
      <Initials name={name} />
      <span className="mp-card-main">
        <span className="mp-card-top">
          <span className="mp-card-name">@{name}</span>
          {chips}
        </span>
        <span className="mp-card-title">{title}</span>
      </span>
      {status && <StatusDot tone={status.tone} label={status.label} />}
    </>
  );
  const classes = ["mp-card", isOpen ? "is-open" : "", selected ? "is-selected" : "", className ?? ""].filter(Boolean).join(" ");
  return (
    <article className={classes}>
      {href ? (
        <a className="mp-card-head" href={href} aria-current={selected ? "true" : undefined}>
          {head}
        </a>
      ) : (
        <button type="button" className="mp-card-head" aria-expanded={children ? isOpen : undefined} onClick={children ? toggle : undefined}>
          {head}
        </button>
      )}
      {!href && isOpen && children && <div className="mp-card-body">{children}</div>}
    </article>
  );
}

interface ReplyBoxProps {
  label: string;
  /** Sends the text; true when it went through. */
  onSend: (text: string) => Promise<boolean>;
  /** Quick-reply chips that fill the box. */
  quick?: readonly string[];
  /** The button's word (Send by default). */
  sendLabel?: string;
  sentKey?: MessageKey;
  failedKey?: MessageKey;
}

/** A reply box with Send and quick-reply chips. */
export function ReplyBox({ label, onSend, quick = [], sendLabel, sentKey = "mineReplySent", failedKey = "mineReplyFailed" }: Readonly<ReplyBoxProps>) {
  const { t } = useLanguage();
  const id = useId();
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  async function send(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const clean = text.trim();
    if (clean === "") return;
    setState("sending");
    const ok = await onSend(clean);
    setState(ok ? "sent" : "failed");
    if (ok) setText("");
  }
  return (
    <form className="mp-reply" onSubmit={(event) => void send(event)}>
      {quick.length > 0 && (
        <div className="mp-quick" role="group" aria-label={t("uiQuickReplies")}>
          {quick.map((line) => (
            <button key={line} type="button" className="mp-quick-chip" onClick={() => setText(line)}>
              {line}
            </button>
          ))}
        </div>
      )}
      <label className="visually-hidden" htmlFor={`${id}-reply`}>
        {label}
      </label>
      <div className="mp-reply-row">
        <textarea
          id={`${id}-reply`}
          className="input mp-reply-input"
          rows={2}
          placeholder={label}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <CtaButton small type="submit" disabled={state === "sending" || text.trim() === ""}>
          {sendLabel ?? t("deskSend")}
        </CtaButton>
      </div>
      {state === "sent" && (
        <p className="hint" role="status">
          {t(sentKey)}
        </p>
      )}
      {state === "failed" && (
        <p className="notice notice-error" role="alert">
          {t(failedKey)}
        </p>
      )}
    </form>
  );
}

/** Filter chips (全部 / 按产品 / …), one pressed at a time. */
export function FilterChips<T extends string>({
  label,
  options,
  value,
  onChange,
}: Readonly<{ label: string; options: readonly { id: T; label: string; color?: string }[]; value: T; onChange: (id: T) => void }>) {
  return (
    <div className="mp-filters" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className="mp-filter"
          aria-pressed={option.id === value}
          style={option.color ? ({ "--tag": option.color } as CSSProperties) : undefined}
          onClick={() => onChange(option.id)}
        >
          {option.color && <span className="mp-filter-dot" aria-hidden="true" />}
          {option.label}
        </button>
      ))}
    </div>
  );
}
