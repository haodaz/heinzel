"use client";

import { useId, useState } from "react";
import { myRequests } from "@/lib/dashboard";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { fill } from "@/lib/office/bubbles";
import { ABOUT_MAX, NOTIFY_GROUPS, achievementsFor, memberLabel, type AchievementId, type NotifyGroup } from "@/lib/profile";
import type { PixelIconName } from "@/lib/ui/pixelIcons";
import { statusTone, type StatusTone } from "@/lib/ui/statusTone";
import { normalizeSenderName } from "@/lib/senderName";
import type { LookColors } from "@/lib/world/appearance";
import { OWNER_SHEET, type VisitorLook } from "@/lib/world/manifest";
import { AppHeader } from "../AppHeader";
import { EmptyState } from "../EmptyState";
import { useLanguage } from "../LanguageProvider";
import { CtaButton, Panel, PixelIcon, StatusDot } from "../ui/kit";
import { saveAppearance, saveDisplayName, useAccount } from "../useAccount";
import { useRequests } from "../useRequests";
import { useSenderName } from "../useSenderName";
import { AvatarEditor } from "../world/AvatarEditor";
import { RecoloredSprite } from "../world/RecoloredSprite";
import { useVisitorLook } from "../world/useVisitorLook";
import { requestAccountDeletion } from "./accountRequests";
import { useProfile, type SaveState } from "./useProfile";

const ACHIEVEMENTS: Record<AchievementId, { icon: PixelIconName; name: MessageKey; line: MessageKey }> = {
  first_request: { icon: "envelope", name: "achFirstRequest", line: "achFirstRequestLine" },
  five_requests: { icon: "scroll", name: "achFiveRequests", line: "achFiveRequestsLine" },
  first_release: { icon: "star", name: "achFirstRelease", line: "achFirstReleaseLine" },
  taste_reference: { icon: "magnifier", name: "achTasteReference", line: "achTasteReferenceLine" },
  two_products: { icon: "globe", name: "achTwoProducts", line: "achTwoProductsLine" },
  night_owl: { icon: "quill", name: "achNightOwl", line: "achNightOwlLine" },
};

const NOTIFY_LABELS: Record<NotifyGroup, MessageKey> = {
  questions: "notifyQuestions",
  progress: "notifyProgress",
  released: "notifyReleased",
  decisions: "notifyDecisions",
  problems: "notifyProblems",
};

const COUNT_TONES: { tone: StatusTone; label: MessageKey }[] = [
  { tone: "open", label: "statusNew" },
  { tone: "progress", label: "profileCountProgress" },
  { tone: "check", label: "statusChecking" },
  { tone: "waiting", label: "statusNeedsYou" },
  { tone: "done", label: "statusDone" },
];

const SAVE_LABELS: Record<SaveState, MessageKey | null> = {
  idle: null,
  saving: "profileSaving",
  saved: "profileSaved",
  device: "profileSavedDevice",
  failed: "profileSaveFailed",
};

/**
 * The profile page, a full page of framed panels in two columns: the header (the pixel avatar standing in a small
 * framed portrait, the name, "仅自己可见 · 自动保存", the member number, 换造型 and 我的公开卡片), 关于你 (login locked,
 * display name, what they work on, saved automatically), 我的需求 (counts by status), 成就, 通知设置 and 沟通语言;
 * footer links to the rules and to asking for the account's deletion.
 */
export function ProfileView() {
  const { t, locale } = useLanguage();
  const id = useId();
  const account = useAccount();
  const user = account.user;
  const { name: localName } = useSenderName();
  const { look, colors, saveLook, saveColors } = useVisitorLook();
  const { state } = useRequests();
  const { profile, member, state: saveState, update } = useProfile(user !== null);
  const [editing, setEditing] = useState(false);
  const [showCard, setShowCard] = useState(false);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [nameState, setNameState] = useState<"idle" | "saved" | "invalid" | "failed">("idle");
  const [deletion, setDeletion] = useState<"idle" | "confirm" | "sent" | "failed">("idle");

  const name = user?.name ?? localName;
  const currentLook: VisitorLook = look ?? user?.look ?? "visitor_1";
  const currentColors = colors ?? user?.lookColors ?? null;
  // the owner is 好大壮 in person: her own sprite, no look to change
  const owner = user?.isOwner === true;
  const avatarLook = owner ? OWNER_SHEET : currentLook;
  const avatarColors = owner ? null : currentColors;
  const mine = state.status === "ready" ? myRequests(state.requests, name, user?.id ?? null) : [];
  const achievements = achievementsFor(mine);
  const earned = achievements.filter((a) => a.earned);
  const memberNo = memberLabel(member);

  function finishLook(nextLook: VisitorLook, nextColors: LookColors | null) {
    saveLook(nextLook);
    saveColors(nextColors);
    setEditing(false);
    if (user) void saveAppearance(nextLook, nextColors).then(() => account.refresh());
  }

  async function saveName() {
    if (nameDraft === null || !user) return;
    const clean = normalizeSenderName(nameDraft);
    if (clean === null) {
      setNameState("invalid");
      return;
    }
    if (clean === user.name) return;
    const ok = await saveDisplayName(clean);
    setNameState(ok ? "saved" : "failed");
    if (ok) void account.refresh();
  }

  const saveLabel = SAVE_LABELS[saveState];
  return (
    <div className="app">
      <AppHeader />
      <main className="mp-page profile-page">
        <a className="mp-back" href="/inbox">
          <span aria-hidden="true">← </span>
          {t("deskBack")}
        </a>
        <section className="mp-panel profile-hero" aria-labelledby={`${id}-name`}>
          <div className="profile-hero-inner">
            <div className="profile-portrait" aria-hidden="true">
              <div className={`profile-portrait-figure`}>
                <RecoloredSprite look={avatarLook} colors={avatarColors} width={132} label={t("avatarPreview")} />
              </div>
            </div>
            <div className="profile-hero-text">
              <h1 id={`${id}-name`} className="mp-page-title">
                {name ?? t("profileGuest")}
              </h1>
              <p className="profile-chips">
                <span className="mp-chip mp-chip-teal">
                  <PixelIcon name="lock" size={12} /> {t("profileOnlyYou")}
                </span>
                <span className="mp-chip">{t("profileAutoSaved")}</span>
              </p>
              {memberNo && <p className="profile-member">{fill(t("profileMember"), { n: memberNo })}</p>}
              <div className="profile-hero-actions">
                {!owner && (
                  <CtaButton tone="gold" small onClick={() => setEditing(true)}>
                    {t("profileEditLook")}
                  </CtaButton>
                )}
                <CtaButton tone="teal" small onClick={() => setShowCard((value) => !value)}>
                  {t("profilePublicCard")}
                </CtaButton>
              </div>
            </div>
            {showCard && (
              <aside className="profile-public-card" aria-label={t("profilePublicCard")}>
                <p className="mp-section-title">{t("profilePublicCardLine")}</p>
                <div className="profile-public-inner">
                  <RecoloredSprite look={avatarLook} colors={avatarColors} width={72} label={t("avatarPreview")} />
                  <div>
                    <strong>@{name ?? t("profileGuest")}</strong>
                    <p className="hint">{profile.about || t("profileAboutEmpty")}</p>
                    <p className="hint">{fill(t("profileBadgeCount"), { count: earned.length })}</p>
                  </div>
                </div>
              </aside>
            )}
          </div>
        </section>

        <div className="mp-grid-2 profile-grid">
          <Panel icon="person" title={t("profileAbout")} lights>
            <div className="field">
              <span>{t("accountLogin")}</span>
              <span className="profile-locked">
                <PixelIcon name="lock" size={14} /> {user?.login ?? t("profileNotSignedIn")}
              </span>
            </div>
            {user && (
              <label className="field">
                {t("accountDisplayName")}
                <input
                  className="input"
                  value={nameDraft ?? user.name}
                  maxLength={60}
                  onChange={(event) => {
                    setNameDraft(event.target.value);
                    setNameState("idle");
                  }}
                  onBlur={() => void saveName()}
                />
                {nameState === "saved" && <span className="hint">{t("profileSaved")}</span>}
                {nameState === "invalid" && <span className="notice notice-error">{t("nameInvalid")}</span>}
                {nameState === "failed" && <span className="notice notice-error">{t("profileSaveFailed")}</span>}
              </label>
            )}
            <label className="field">
              {t("profileAboutLabel")}
              <textarea
                className="input profile-about"
                rows={3}
                maxLength={ABOUT_MAX}
                placeholder={t("profileAboutPlaceholder")}
                value={profile.about}
                onChange={(event) => update({ about: event.target.value })}
              />
            </label>
            <p className="hint profile-counter">
              {[...profile.about].length} / {ABOUT_MAX}
              {saveLabel && <span role="status"> · {t(saveLabel)}</span>}
            </p>
          </Panel>

          <Panel icon="scroll" title={t("mineTitle")} actions={<a href="/mine">{t("deskSeeMine")} ›</a>}>
            {mine.length === 0 ? (
              <EmptyState art="triage" line={t("mineEmpty")} action={<CtaButton href="/desk" small>{t("mineGoDesk")}</CtaButton>} compact />
            ) : (
              <div className="mp-stat-row">
                {COUNT_TONES.map(({ tone, label }) => (
                  <div key={tone} className="mp-stat">
                    <strong>{mine.filter((r) => statusTone(r.status) === tone).length}</strong>
                    <StatusDot tone={tone} label={t(label)} />
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel icon="trophy" title={t("profileAchievements")} actions={<span className="mp-chip mp-chip-gold">{earned.length} / {achievements.length}</span>}>
            {earned.length === 0 && <EmptyState art="reporter" line={t("profileAchievementsEmpty")} compact />}
            <ul className="badges">
              {achievements.map((a) => (
                <li key={a.id} className={`badge${a.earned ? " is-earned" : ""}`}>
                  <span className="badge-icon">
                    <PixelIcon name={ACHIEVEMENTS[a.id].icon} size={28} />
                  </span>
                  <span className="badge-text">
                    <strong>{t(ACHIEVEMENTS[a.id].name)}</strong>
                    <span className="hint">
                      {t(ACHIEVEMENTS[a.id].line)}
                      {a.progress && !a.earned && ` (${a.progress.have} / ${a.progress.need})`}
                    </span>
                  </span>
                  {a.earned && <span className="visually-hidden">{t("profileEarned")}</span>}
                </li>
              ))}
            </ul>
          </Panel>

          <Panel icon="bell" title={t("profileNotify")} collapsible>
            <p className="hint">{t("profileNotifyLine")}</p>
            <ul className="toggles">
              {NOTIFY_GROUPS.map((group) => (
                <li key={group}>
                  <label className="toggle">
                    <input
                      type="checkbox"
                      checked={profile.prefs.notify[group]}
                      onChange={(event) => update({ prefs: { ...profile.prefs, notify: { ...profile.prefs.notify, [group]: event.target.checked } } })}
                    />
                    <span className="toggle-track" aria-hidden="true" />
                    {t(NOTIFY_LABELS[group])}
                  </label>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel icon="globe" title={t("profileLanguage")} collapsible>
            <p className="hint">{t("profileLanguageLine")}</p>
            <div className="mp-filters" role="radiogroup" aria-label={t("profileLanguage")}>
              {(["zh", "en"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  className="mp-filter"
                  aria-checked={profile.prefs.locale === option}
                  onClick={() => update({ prefs: { ...profile.prefs, locale: option } })}
                >
                  {option === "zh" ? "中文" : "English"}
                </button>
              ))}
            </div>
          </Panel>
        </div>

        <footer className="profile-footer">
          <a href="/profile/rules">{t("profileRules")}</a>
          <span aria-hidden="true">·</span>
          {user && deletion === "idle" && (
            <button type="button" className="button-link" onClick={() => setDeletion("confirm")}>
              {t("profileDelete")}
            </button>
          )}
          {user && deletion === "confirm" && (
            <span className="profile-delete-confirm" role="group" aria-label={t("profileDelete")}>
              {t("profileDeleteConfirm")}{" "}
              <button
                type="button"
                className="button button-small button-danger"
                onClick={() => void requestAccountDeletion(user, locale).then((ok) => setDeletion(ok ? "sent" : "failed"))}
              >
                {t("profileDeleteSend")}
              </button>{" "}
              <button type="button" className="button button-small" onClick={() => setDeletion("idle")}>
                {t("nameCancel")}
              </button>
            </span>
          )}
          {deletion === "sent" && <span role="status">{t("profileDeleteSent")}</span>}
          {deletion === "failed" && <span role="alert">{t("profileDeleteFailed")}</span>}
        </footer>
      </main>
      {editing && !owner && <AvatarEditor initialLook={currentLook} initialColors={currentColors} name={name} onDone={finishLook} onClose={() => setEditing(false)} />}
    </div>
  );
}
