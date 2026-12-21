"use client";

import type { Locale } from "@/lib/i18n/locale";
import type { PixelIconName } from "@/lib/ui/pixelIcons";
import { useLanguage } from "../LanguageProvider";
import { Panel } from "../ui/kit";
import { PageFrame } from "../ui/PageFrame";

interface Section {
  icon: PixelIconName;
  title: Record<Locale, string>;
  lines: Record<Locale, string[]>;
}

const SECTIONS: readonly Section[] = [
  {
    icon: "book",
    title: { zh: "工坊规则", en: "Workshop rules" },
    lines: {
      zh: [
        "需求写清楚一件事：哪个产品、哪里不对、希望变成什么样。前台精灵会一次问一个问题帮你写清楚。",
        "小修小补通过全部检查后会直接上线；新功能、口味类改动和大改动要等好大壮看过再上线。",
        "请友善。不要在需求里放密码、身份证号或别人的隐私信息。",
      ],
      en: [
        "One thing per request: which product, what is wrong, what it should become. The reception elf asks one question at a time to help.",
        "Small fixes that pass every check go live directly; new features, taste changes and big changes wait for Hao Dazhuang.",
        "Be kind. Never put passwords, ID numbers or other people's private details in a request.",
      ],
    },
  },
  {
    icon: "lock",
    title: { zh: "隐私", en: "Privacy" },
    lines: {
      zh: [
        "我们保存：登录名、称呼、密码的加盐哈希（不存明文）、造型和颜色、你写的“关于你”、你的需求、附件和对话、通知设置。",
        "只有夜班工坊的服务器能读写数据库；你的个人主页只有你自己能看到。看板上别人只能看到你的称呼和需求。",
        "需求会交给夜班的 AI（Claude、Qwen 或 Meta 的模型）处理，用来分诊、修复和写晨报。",
        "设备上只存语言、造型、称呼和登录会话（30 天内自动续期）。",
      ],
      en: [
        "We keep: your login, the name we call you, a salted hash of your password (never the password), your look and colours, your “about you”, your requests, files and threads, and your notification settings.",
        "Only the workshop's server reads and writes the database; your profile page is visible to you alone. Others on the board see your name and your requests.",
        "Requests are handled by the night crew's AI (Claude, Qwen or Meta models) for triage, fixes and the morning report.",
        "Your device keeps only the language, your look, your name and the sign-in session (renewed for 30 days while you use it).",
      ],
    },
  },
  {
    icon: "door",
    title: { zh: "删除账号", en: "Deleting your account" },
    lines: {
      zh: ["在个人菜单或个人主页点“申请删除账号”，好大壮会收到留言，手动删除账号和相关数据，并告诉你。"],
      en: ["Choose “Request account deletion” in the profile menu or on your profile page: Hao Dazhuang gets a message, deletes the account and its data by hand, and tells you."],
    },
  },
];

/** 规则与隐私: what the workshop expects, what it keeps and how to leave, in framed panels. */
export function RulesView() {
  const { t, locale } = useLanguage();
  return (
    <PageFrame scene="moon" icon="book" title={t("profileRules")} subtitle={t("rulesSubtitle")} back={{ href: "/profile", label: t("profilePageLink") }} narrow>
      {SECTIONS.map((section) => (
        <Panel key={section.title.en} icon={section.icon} title={section.title[locale]}>
          <ul className="rules-list">
            {section.lines[locale].map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </Panel>
      ))}
    </PageFrame>
  );
}
