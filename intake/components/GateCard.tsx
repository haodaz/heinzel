"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { readDeviceValue, subscribeToDeviceValues, writeDeviceValue } from "@/lib/deviceStorage";
import { withFeedbackSource } from "@/lib/feedbackSource";
import { SIGNED_IN_KEY, defaultGateTab, type GateTab } from "@/lib/gate";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { MAX_LOGIN_LENGTH, normalizeLogin } from "@/lib/loginName";
import { MIN_PASSWORD_LENGTH } from "@/lib/passwordRules";
import { MAX_SENDER_NAME_LENGTH, normalizeSenderName } from "@/lib/senderName";
import type { LookColors } from "@/lib/world/appearance";
import type { VisitorLook } from "@/lib/world/manifest";
import { prefetchEngine } from "@/lib/world3d/loadEngine";
import { useLanguage } from "./LanguageProvider";
import { accountError, registerAccount, saveAppearance, signInAccount, type AccountError } from "./useAccount";
import { AvatarEditor } from "./world/AvatarEditor";
import { useVisitorLook } from "./world/useVisitorLook";

const ACCOUNT_ERRORS: Record<AccountError, MessageKey> = {
  name_taken: "accountNameTaken",
  login_taken: "accountLoginTaken",
  wrong_credentials: "accountWrong",
  wrong_invite: "accountWrongInvite",
  too_many_attempts: "accountTooMany",
  invalid_request: "accountInvalid",
  failed: "accountFailed",
};

type GateError = { kind: "account"; error: AccountError } | { kind: "message"; key: MessageKey };

const readTab = () => defaultGateTab(readDeviceValue);
// the server knows nothing of the device: it renders the sign-up tab, the browser switches for a returning device
const readServerTab = (): GateTab => "signup";

/**
 * The gate page: ONE card with two tabs. "第一次来 · 注册" (the first tab on a device that never came in) takes the
 * invite code, a login, the name we call the person and a password, and passes the gate and creates the account in
 * one request (POST /api/account checks the invite code); the avatar editor follows, then the workshop. "已有账号 ·
 * 登录" signs in with login and password; a wrong one points to the sign-up tab, keeping the login typed. A small
 * link under the sign-up form enters with the invite code alone (a guest, as the old team-code form did).
 */
export function GateCard({ source = null }: Readonly<{ source?: string | null }>) {
  const { t } = useLanguage();
  const router = useRouter();
  const { look, colors, saveLook, saveColors } = useVisitorLook();
  const deviceTab = useSyncExternalStore(subscribeToDeviceValues, readTab, readServerTab);
  const [chosenTab, setChosenTab] = useState<GateTab | null>(null);
  const tab = chosenTab ?? deviceTab;
  const [invite, setInvite] = useState("");
  const [login, setLogin] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<GateError | null>(null);
  const [busy, setBusy] = useState(false);
  const [registered, setRegistered] = useState<string | null>(null);

  const inbox = withFeedbackSource("/inbox", source);

  function enter() {
    router.replace(inbox);
  }

  /** Past the gate: remember the device and start downloading the 3D engine while the next page loads. */
  function passed() {
    writeDeviceValue(SIGNED_IN_KEY, "1");
    prefetchEngine();
  }

  function switchTab(next: GateTab) {
    setChosenTab(next);
    setError(null);
  }

  async function signUp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanLogin = normalizeLogin(login);
    if (cleanLogin === null) {
      setError({ kind: "message", key: "accountLoginInvalid" });
      return;
    }
    const cleanName = normalizeSenderName(displayName);
    if (cleanName === null) {
      setError({ kind: "message", key: "nameInvalid" });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const user = await registerAccount({ login: cleanLogin, displayName: cleanName, password, inviteCode: invite.trim() });
      passed();
      setRegistered(user.name);
    } catch (caught) {
      setError({ kind: "account", error: accountError(caught) });
      setBusy(false);
    }
  }

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signInAccount(login, password);
      passed();
      enter();
    } catch (caught) {
      setError({ kind: "account", error: accountError(caught) });
      setBusy(false);
    }
  }

  /** The secondary way in: the invite code alone, no account (a guest on this device). */
  async function lookAround() {
    if (invite.trim() === "") {
      setError({ kind: "message", key: "gateNeedInvite" });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: invite.trim() }),
      });
      if (response.ok) {
        passed();
        enter();
        return;
      }
      setError({ kind: "message", key: response.status === 401 ? "accountWrongInvite" : "gateFailed" });
    } catch {
      setError({ kind: "message", key: "gateFailed" });
    }
    setBusy(false);
  }

  async function finishLook(nextLook: VisitorLook, nextColors: LookColors | null) {
    saveLook(nextLook);
    saveColors(nextColors);
    await saveAppearance(nextLook, nextColors);
    enter();
  }

  let alert = null;
  if (error?.kind === "account" && error.error === "wrong_credentials") {
    alert = (
      <p className="notice notice-error" role="alert">
        {t("gateWrongLogin")}{" "}
        <button type="button" className="button button-link" onClick={() => switchTab("signup")}>
          {t("gateSwitchSignUp")}
        </button>
      </p>
    );
  } else if (error) {
    alert = (
      <p className="notice notice-error" role="alert">
        {t(error.kind === "account" ? ACCOUNT_ERRORS[error.error] : error.key)}
      </p>
    );
  }

  const loginField = (
    <label className="field">
      {t("accountLogin")}
      <input
        className="input"
        name="login"
        autoComplete="username"
        maxLength={MAX_LOGIN_LENGTH}
        required
        value={login}
        onChange={(event) => setLogin(event.target.value)}
      />
      {tab === "signup" && <span className="hint">{t("accountLoginHint")}</span>}
    </label>
  );

  return (
    <div className="gate gate-card-wrap">
      <section className="card gate-card">
        <div className="gate-tabs" role="tablist" aria-label={t("gateTabsLabel")}>
          <button
            type="button"
            role="tab"
            id="gate-tab-signup"
            aria-controls="gate-panel"
            aria-selected={tab === "signup"}
            className="gate-tab"
            onClick={() => switchTab("signup")}
          >
            {t("gateTabSignUp")}
          </button>
          <button
            type="button"
            role="tab"
            id="gate-tab-signin"
            aria-controls="gate-panel"
            aria-selected={tab === "signin"}
            className="gate-tab"
            onClick={() => switchTab("signin")}
          >
            {t("gateTabSignIn")}
          </button>
        </div>
        {tab === "signup" ? (
          <form
            id="gate-panel"
            role="tabpanel"
            aria-labelledby="gate-tab-signup"
            className="stack gate-form"
            onSubmit={(event) => void signUp(event)}
          >
            <label className="field">
              {t("registerInvite")}
              <input
                className="input"
                name="inviteCode"
                autoComplete="off"
                required
                value={invite}
                onChange={(event) => setInvite(event.target.value)}
              />
            </label>
            {loginField}
            <label className="field">
              {t("accountDisplayName")}
              <input
                className="input"
                name="displayName"
                autoComplete="nickname"
                maxLength={MAX_SENDER_NAME_LENGTH}
                required
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
              />
            </label>
            <label className="field">
              {t("accountPassword")}
              <input
                className="input"
                type="password"
                name="password"
                autoComplete="new-password"
                minLength={MIN_PASSWORD_LENGTH}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <span className="hint">{t("accountPasswordHint")}</span>
            </label>
            {alert}
            <button className="button button-primary button-wide" type="submit" disabled={busy}>
              {busy ? t("gateSigningUp") : t("gateSignUpSubmit")}
            </button>
            <button type="button" className="button button-link gate-guest" disabled={busy} onClick={() => void lookAround()}>
              {t("gateGuest")}
            </button>
          </form>
        ) : (
          <form
            id="gate-panel"
            role="tabpanel"
            aria-labelledby="gate-tab-signin"
            className="stack gate-form"
            onSubmit={(event) => void signIn(event)}
          >
            {loginField}
            <label className="field">
              {t("accountPassword")}
              <input
                className="input"
                type="password"
                name="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            {alert}
            <button
              className="button button-primary button-wide"
              type="submit"
              disabled={busy || login.trim() === "" || password === ""}
            >
              {t("accountSignIn")}
            </button>
          </form>
        )}
      </section>
      <p className="hint gate-ask">{t("gateInviteAsk")}</p>
      {registered !== null && (
        <AvatarEditor
          initialLook={look ?? "visitor_1"}
          initialColors={colors}
          name={registered}
          onDone={(nextLook, nextColors) => void finishLook(nextLook, nextColors)}
          onClose={enter}
        />
      )}
    </div>
  );
}
