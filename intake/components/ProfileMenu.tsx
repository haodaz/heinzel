"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { MAX_LOGIN_LENGTH, normalizeLogin, signInLogin } from "@/lib/loginName";
import { navigateTo } from "@/lib/navigate";
import { loadNotifications } from "@/lib/notifications";
import { fill } from "@/lib/office/bubbles";
import { MIN_PASSWORD_LENGTH } from "@/lib/passwordRules";
import { MAX_SENDER_NAME_LENGTH, normalizeSenderName } from "@/lib/senderName";
import type { LookColors } from "@/lib/world/appearance";
import type { VisitorLook } from "@/lib/world/manifest";
import { useLanguage } from "./LanguageProvider";
import { accountError, registerAccount, saveAppearance, signInAccount, useAccount, type AccountError } from "./useAccount";
import { AvatarEditor } from "./world/AvatarEditor";
import { SpriteThumb } from "./world/SpriteThumb";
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

/** After signing in or registering on the gate page, the workshop is the next page. */
function leaveGate() {
  if (window.location.pathname === "/") navigateTo("/inbox");
}

/**
 * The profile button at the top right. Signed out: 登录, with 注册 inside. Signed in: the pixel avatar and the display
 * name, opening a drop-down with the login (small), 换造型, 我的需求, 通知 (unread count), 管理后台 (owner only) and 退出.
 * The avatar editor opens from here, and by itself right after registering.
 */
export function ProfileMenu() {
  const { t } = useLanguage();
  const account = useAccount();
  const { look, colors, saveLook, saveColors } = useVisitorLook();
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [editing, setEditing] = useState<"menu" | "registered" | null>(null);
  const [unread, setUnread] = useState(0);
  const user = account.user;
  const userId = user?.id ?? null;

  useEffect(() => {
    if (userId === null) return;
    let active = true;
    void loadNotifications().then((list) => {
      if (active) setUnread(list.unread);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  // Escape or a click elsewhere closes the drop-down
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    function onDown(event: MouseEvent) {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  const currentLook: VisitorLook = look ?? user?.look ?? "visitor_1";
  const currentColors = colors ?? user?.lookColors ?? null;

  function finishLook(nextLook: VisitorLook, nextColors: LookColors | null) {
    const after = editing;
    saveLook(nextLook);
    saveColors(nextColors);
    setEditing(null);
    if (user) void saveAppearance(nextLook, nextColors).then(() => account.refresh());
    if (after === "registered") leaveGate();
  }

  async function signOut() {
    await fetch("/api/session", { method: "DELETE" }).catch(() => undefined);
    navigateTo("/");
  }

  const editor = editing && (
    <AvatarEditor initialLook={currentLook} initialColors={currentColors} onDone={finishLook} onClose={() => setEditing(null)} />
  );

  if (!user) {
    return (
      <div className="profile" ref={root}>
        <button
          type="button"
          className="chip chip-button profile-button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
        >
          {t("profileSignIn")}
        </button>
        {open && (
          <div id={panelId} className="profile-panel" role="group" aria-label={t(mode === "signin" ? "accountSignInTitle" : "registerTitle")}>
            <div className="profile-tabs" role="group">
              <button type="button" className="chip chip-button" aria-pressed={mode === "signin"} onClick={() => setMode("signin")}>
                {t("profileSignIn")}
              </button>
              <button type="button" className="chip chip-button" aria-pressed={mode === "register"} onClick={() => setMode("register")}>
                {t("profileRegister")}
              </button>
            </div>
            {mode === "signin" ? (
              <SignInForm
                onDone={() => {
                  setOpen(false);
                  void account.refresh();
                  leaveGate();
                }}
              />
            ) : (
              <RegisterForm
                logins={account.logins || !account.available}
                onDone={() => {
                  setOpen(false);
                  void account.refresh();
                  setEditing("registered");
                }}
              />
            )}
            <button
              type="button"
              className="button button-link profile-look"
              onClick={() => {
                setOpen(false);
                setEditing("menu");
              }}
            >
              {t("profileLook")}
            </button>
          </div>
        )}
        {editor}
      </div>
    );
  }

  return (
    <div className="profile" ref={root}>
      <button
        type="button"
        className="chip chip-button profile-button is-signed-in"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={fill(t("profileMenuLabel"), { name: user.name })}
        onClick={() => setOpen((value) => !value)}
      >
        <SpriteThumb id={currentLook} width={26} crop="portrait" className="profile-avatar" />
        <span className="profile-name">{user.name}</span>
        {unread > 0 && <span className="count is-busy profile-dot">{unread}</span>}
      </button>
      {open && (
        <div id={panelId} className="profile-panel profile-menu" role="group" aria-label={fill(t("profileMenuLabel"), { name: user.name })}>
          <p className="profile-login">{fill(t("accountLoginShown"), { login: user.login })}</p>
          <ul>
            <li>
              <button
                type="button"
                className="profile-item"
                onClick={() => {
                  setOpen(false);
                  setEditing("menu");
                }}
              >
                {t("profileLook")}
              </button>
            </li>
            <li>
              <a className="profile-item" href="/mine">
                {t("profileMine")}
              </a>
            </li>
            <li>
              <a className="profile-item" href="/mine#notifications">
                {t("profileNotifications")}
                {unread > 0 && <span className="count is-busy">{fill(t("profileUnread"), { count: unread })}</span>}
              </a>
            </li>
            {user.isOwner && (
              <li>
                <a className="profile-item" href="/studio">
                  {t("profileStudio")}
                </a>
              </li>
            )}
            <li>
              <button type="button" className="profile-item" onClick={() => void signOut()}>
                {t("signOut")}
              </button>
            </li>
          </ul>
        </div>
      )}
      {editor}
    </div>
  );
}

function SignInForm({ onDone }: Readonly<{ onDone: () => void }>) {
  const { t } = useLanguage();
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<AccountError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = signInLogin(login);
    if (clean === null) {
      setError("invalid_request");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signInAccount(clean, password);
      onDone();
    } catch (caught) {
      setError(accountError(caught));
      setBusy(false);
    }
  }

  return (
    <form className="stack profile-form" aria-label={t("accountSignInTitle")} onSubmit={(event) => void submit(event)}>
      <label className="field">
        {t("accountLogin")}
        <input className="input" name="login" autoComplete="username" maxLength={MAX_LOGIN_LENGTH} value={login} onChange={(e) => setLogin(e.target.value)} />
      </label>
      <label className="field">
        {t("accountPassword")}
        <input
          className="input"
          type="password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {error && (
        <p className="notice notice-error" role="alert">
          {t(ACCOUNT_ERRORS[error])}
        </p>
      )}
      <button type="submit" className="button button-primary" disabled={busy}>
        {t("accountSignIn")}
      </button>
    </form>
  );
}

/** Registration: 登录名, 怎么称呼你, 密码 and 邀请码, nothing else (the look is the avatar editor's job). */
export function RegisterForm({ logins, onDone }: Readonly<{ logins: boolean; onDone: () => void }>) {
  const { t } = useLanguage();
  const [login, setLogin] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [invite, setInvite] = useState("");
  const [invalid, setInvalid] = useState<"login" | "name" | null>(null);
  const [error, setError] = useState<AccountError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = normalizeSenderName(name);
    const cleanLogin = logins ? normalizeLogin(login) : null;
    if (logins && cleanLogin === null) {
      setInvalid("login");
      return;
    }
    if (cleanName === null) {
      setInvalid("name");
      return;
    }
    setInvalid(null);
    setBusy(true);
    setError(null);
    try {
      await registerAccount({ login: cleanLogin ?? undefined, displayName: cleanName, password, inviteCode: invite.trim() });
      onDone();
    } catch (caught) {
      setError(accountError(caught));
      setBusy(false);
    }
  }

  return (
    <form className="stack profile-form" aria-label={t("registerTitle")} onSubmit={(event) => void submit(event)}>
      {logins && (
        <label className="field">
          {t("accountLogin")}
          <input
            className="input"
            name="login"
            autoComplete="username"
            maxLength={MAX_LOGIN_LENGTH}
            aria-invalid={invalid === "login"}
            value={login}
            onChange={(e) => setLogin(e.target.value)}
          />
          <span className="hint">{t("accountLoginHint")}</span>
        </label>
      )}
      <label className="field">
        {t("accountDisplayName")}
        <input
          className="input"
          name="displayName"
          autoComplete="nickname"
          maxLength={MAX_SENDER_NAME_LENGTH}
          aria-invalid={invalid === "name"}
          value={name}
          onChange={(e) => setName(e.target.value)}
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
          onChange={(e) => setPassword(e.target.value)}
        />
        <span className="hint">{t("accountPasswordHint")}</span>
      </label>
      <label className="field">
        {t("registerInvite")}
        <input className="input" name="inviteCode" autoComplete="off" required value={invite} onChange={(e) => setInvite(e.target.value)} />
        <span className="hint">{t("registerInviteHint")}</span>
      </label>
      {invalid && (
        <p className="notice notice-error" role="alert">
          {t(invalid === "login" ? "accountLoginInvalid" : "nameInvalid")}
        </p>
      )}
      {error && (
        <p className="notice notice-error" role="alert">
          {t(ACCOUNT_ERRORS[error])}
        </p>
      )}
      <button type="submit" className="button button-primary" disabled={busy}>
        {t("registerSubmit")}
      </button>
    </form>
  );
}
