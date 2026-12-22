# Heinzel 晨报 / Morning report — 2026-12-22

> 昨夜 3 项小修复已自动上线(云溪学情雷达 HZ-0008、云溪课后伙伴 HZ-0010、云溪家校信使 HZ-0011),但课后伙伴的“满员课程仍可报名”修复 HZ-0012 两次检查未通过、没有上线;总花费 0.8369 美元,预算 15 美元,未超支。现在有 2 件事等你决定(HZ-0013、HZ-0009),另有 1 个失败(HZ-0012)需要你看一眼。
>
> 3 small fixes went live overnight (Learning Radar HZ-0008, After-school Buddy HZ-0010, Parent Messenger HZ-0011), but the After-school Buddy fix for full courses still accepting sign-ups, HZ-0012, failed its checks twice and is not live; cost was $0.8369 of the $15 budget, which was not exceeded. 2 items need your decision (HZ-0013, HZ-0009) and 1 failure (HZ-0012) needs a look.

## 1. 洞察简报 / Insight brief

所有需求 / All requests so far: **13** · 上次晨报后新增 / new since the last report: **6** (HZ-0008, HZ-0009, HZ-0010, HZ-0011, HZ-0012, HZ-0013)

### 自上次以来 / New since last night

- （无 / none）

### 主题 / Themes

按产品和类型归类（规则）。/ Grouped by product and kind (rules).

| 主题 / Theme | 数量 / Count | 谁提的 / Asked by | 引用 / Quotes |
|---|---|---|---|
| 云溪学情雷达 / Yunxi Learning Radar · bug | 4 | ww, 刘新 | HZ-0005 ww: "查询页科目下拉缺少体育 云溪学情雷达的查询页（https://demo.aiyeban.com/query）里，下拉框中没有体育科目。 完成标准: 查询页的科目下拉中能看到并选择体…"<br>HZ-0006 刘新: "切换顶部tab后高亮没有跟着移动 在云溪学情雷达里切换最上方的tab栏时，高亮显示没有跟着带过来。从「问数据」切换到「成绩趋势」后，高亮仍停留在原来的「问数据」tab上。 完成标准…"<br>HZ-0007 刘新: "学情雷达首页左上角文字颜色在黑底上看不清 首页左上角圈出来的位置，文字颜色在黑色底色上看不太清，希望把文字颜色改为绿色或蓝色。 完成标准: 首页左上角圈出的文字在黑色底色上清晰可读…" |
| 云溪家校信使 / Yunxi Parent Messenger · bug | 3 | Test Bot, 小林 | HZ-0003 Test Bot: "一键整理的英文版里还有中文句子 在新建通知页用示例草稿点一键整理后，生成的英文版里有两句还是中文。希望英文版全部是英文。 完成标准: 用示例草稿点一键整理后，英文版里没有任何中文句…"<br>HZ-0004 Test Bot: "[TEST] 云溪家校信使：中文界面里通知详情的附件那一栏还写着英文 "Attachment"，没有翻译成中文。 页面: https://notice.aiyeban.com/"<br>HZ-0011 小林: "已读回执里班级阅读率超过100% 老师端「期末考试安排」通知的已读回执页，七年级1班阅读率显示3,500%，八年级2班显示350%，但合计一行的85%是对的。 完成标准: 每个班的…" |
| 云溪课后伙伴 / Yunxi After-school Buddy · bug | 2 | ww, Mei | HZ-0010 ww: "课后伙伴“星期”只显示周一到周四，缺周五 课后伙伴里的“星期”只有周一到周四，少了周五。我希望显示周一到周五就行，周六周日不用显示，让大家休息一下。 完成标准: “星期”处显示周一…"<br>HZ-0012 Mei: "Full Thursday courses show negative seats and still have Sign up On After-school Buddy, Th…" |
| Heinzel 夜班工坊 / Heinzel Night Workshop · message | 1 | ww | HZ-0009 ww: "给好大壮的留言：测试留言 测测留言能否看到 完成标准: 好大壮看到这条留言 细节: - 留言原文：测测留言能否看到 类型 给好大壮的留言 · 交给 好大壮 · 新功能、界面审美和大…" |
| 云溪家校信使 / Yunxi Parent Messenger · iteration | 1 | Kai | HZ-0013 Kai: "Suggestion: one more reminder next morning for unread parents "one more reminder the next …" |
| 云溪课后伙伴 / Yunxi After-school Buddy · iteration | 1 | Test Bot | HZ-0002 Test Bot: "[TEST] 课后伙伴的课程列表：星期筛选里没有周五，周五的课都选不出来。 页面: https://afterschool.aiyeban.com/courses" |
| 其他 / 不确定 / Other / not sure · bug | 1 | Test Bot | HZ-0001 Test Bot: "[TEST] Local end-to-end check: the save button on the booking page does nothing. Screensho…" |

### 冲突 / Conflicts

- （无 / none）

### 产品洞察 / Product insights

- （无 / none）

### 给好大壮的建议 / Recommendations for 好大壮

- （无 / none）

### 信号 / Signals

- （无 / none）

## 2. 工作总结 / Work summary

**今早请你 / For you this morning**

1. **HZ-0013** 决定云溪家校信使是否可以给未读家长增加“次日早晨第二次提醒”,这会改变已定的“只提醒一次”规则,在你决定前不会开工。
   Decide whether Yunxi Parent Messenger may send unread parents a second reminder the next morning; it changes the agreed one-reminder rule and nothing gets built until you decide.
2. **HZ-0012** 看一下云溪课后伙伴的失败:`addSignup` 和 `SignupForm` 仍会为满员时段保存报名,而且新测试还没在旧代码上验证会失败,需要你决定如何继续。
   Look at the Yunxi After-school Buddy failure: `addSignup` and `SignupForm` still save a sign-up for a full slot and the new tests were never confirmed to fail on the old code, so decide how to proceed.
3. **HZ-0009** ww 给你留了一条测试留言,用来确认消息能送达负责人;确认收到即可,无需改代码。
   ww left you a test note to check that messages reach the owner; just confirm you received it, no code change needed.

- 🚀 已直接上线 / Released live: **3**
  - HZ-0008 · 云溪学情雷达 / Yunxi Learning Radar · ww · [线上 / live](https://demo.aiyeban.com) · [预览 / preview](https://heinzel-demo-git-heinzel-hz-0008-show-chinese-s-ca07fb-elodie1.vercel.app) · [对比 / diff](https://github.com/haodaz/heinzel/compare/main...heinzel/HZ-0008-show-chinese-school-names-on)
  - HZ-0010 · 云溪课后伙伴 / Yunxi After-school Buddy · ww · [线上 / live](https://afterschool.aiyeban.com) · [预览 / preview](https://heinzel-afterschool-git-heinzel-hz-0010-show-mo-22ac03-elodie1.vercel.app) · [对比 / diff](https://github.com/haodaz/heinzel/compare/main...heinzel/HZ-0010-show-monday-to-friday-add)
  - HZ-0011 · 云溪家校信使 / Yunxi Parent Messenger · 小林 · [线上 / live](https://notice.aiyeban.com) · [预览 / preview](https://heinzel-notice-git-heinzel-hz-0011-fix-per-clas-c0cf25-elodie1.vercel.app) · [对比 / diff](https://github.com/haodaz/heinzel/compare/main...heinzel/HZ-0011-fix-per-class-read-rate)
- 👀 等好大壮批准上线 / Waiting for 好大壮's approval (preview ready): **0**
- 🙋 等好大壮决定 / Needs 好大壮's decision: **2**
  - HZ-0009 · Heinzel 夜班工坊 / Heinzel Night Workshop · ww: ww left a test note for 好大壮 on Heinzel 夜班工坊 (Heinzel Night Workshop) to check that messages reach the owner, so it is a message and needs no code change.
  - HZ-0013 · 云溪家校信使 / Yunxi Parent Messenger · Kai: Yunxi Parent Messenger would get a new second reminder the next morning for unread parents, which changes the decided one-reminder rule and needs Hao Dazhuang's decision before anything is built.
- ↩️ 上线后被 SonarQube 拦下、已撤回 / Reverted after SonarQube on main: **0**
- ❌ 没做成 / Failed: **1**
  - HZ-0012: checks failed twice: The brief says a full course must never be offered or accepted, and that if a signup handler lives in demo-afterschool/ it must reject a sign-up when seats left is 0 or fewer. The review itself says `addSignup` and `SignupForm` are in that folder and still save a signup for a full slot. This happens when opening `/signup?slot=<full slot>` directly or picking the slot in the form's dropdown. Make `addSignup` and `SignupForm` use `canSignUp` and refuse a full slot, with a clear message in the form; Add a test showing that signing up for a full slot (for example capacity 10 with 10 or more enrolled) is rejected. The brief requires this once the handler is changed. The test must fail on the old code and pass on the new code.; The review could not run the new tests against the old code. It only checked by reading `origin/main` that they would fail. Please confirm the new tests fail on the old code, for example by stashing the `lib/courses.ts` change and running `vitest`.; Do not touch the data, the weekday filter or the wording for courses that still have seats. The current change respects this, so keep it that way.
- 💬 等提问人回复 / Waiting for the requester: **0**
- ⏳ 未处理 / Not reached: **0**
- 💰 花费 / Cost of the night: **$0.8561** of $15.00 (Meta $0.1967 · Claude API $0.6218 · Qwen $0.0376) — 按假设单价估算，请对照控制台 / at assumed prices, check the consoles; Claude Code: subscription (reported $2.31 equivalent)
- ✍️ 洞察简报 / Insight brief: rules · 晨报开头 / Report top: Claude claude-sonnet-5-5
  - ⚠️ 洞察简报 / insight brief: Claude claude-sonnet-5-5 gave no usable JSON answer; Qwen qwen-plus failed: ModelStreamStalledError: Model stream stalled: Model provider qwen sent no first byte of its streamed answer within 60 s (firstByteTimeoutMs; 2 attempts, each stalled). Send the turn again, or pick another model. To wait longer, raise first; Meta muse-ember-1.0 gave no usable JSON answer; 改用 / used rules (Claude 已计入预算 / Claude counted in the budget: $0.1436)

SonarQube: 免费版没有分支分析，合并后 main 上的 Sonar 是最终关口：直接上线的改动如果没过质量门，会自动撤回。/ Branch analysis is not on the free plan; Sonar on main after merge is the final gate: an auto release whose quality gate fails is reverted.

## 3. 每个需求 / Each request

### HZ-0008 · 云溪学情雷达 / Yunxi Learning Radar · ww

- 🚀 已直接上线 / released live · kind: bug · status: done · tries: 1
- 原因 / Why: auto release: small copy/translation fix in edu-dashboard; 2 file(s), 17 line(s) (limits 3 / 80); lint, typecheck, tests and the Tirion review passed
- 分支 / Branch: `heinzel/HZ-0008-show-chinese-school-names-on`
- 对比 / Compare: https://github.com/haodaz/heinzel/compare/main...heinzel/HZ-0008-show-chinese-school-names-on
- 预览 / Preview: https://heinzel-demo-git-heinzel-hz-0008-show-chinese-s-ca07fb-elodie1.vercel.app
- 检查 / Checks: lint ✓, typecheck ✓, test ✓
- 发布决定 / Release decision: **直接上线 / auto** — small copy/translation fix in edu-dashboard; 2 file(s), 17 line(s) (limits 3 / 80); lint, typecheck, tests and the Tirion review passed
- 合并 / Merged into main: `4d771215a4` · 线上 / Live: https://demo.aiyeban.com
- SonarQube: SonarQube quality gate OK on main at 4d77121

### HZ-0009 · Heinzel 夜班工坊 / Heinzel Night Workshop · ww

- 🙋 等你 / needs you · kind: message · status: needs_you
- 原因 / Why: ww left a test note for 好大壮 on Heinzel 夜班工坊 (Heinzel Night Workshop) to check that messages reach the owner, so it is a message and needs no code change.

### HZ-0010 · 云溪课后伙伴 / Yunxi After-school Buddy · ww

- 🚀 已直接上线 / released live · kind: bug · status: done · tries: 1
- 原因 / Why: auto release: small bug fix in afterschool; 2 file(s), 17 line(s) (limits 3 / 80); lint, typecheck, tests and the Tirion review passed
- 分支 / Branch: `heinzel/HZ-0010-show-monday-to-friday-add`
- 对比 / Compare: https://github.com/haodaz/heinzel/compare/main...heinzel/HZ-0010-show-monday-to-friday-add
- 预览 / Preview: https://heinzel-afterschool-git-heinzel-hz-0010-show-mo-22ac03-elodie1.vercel.app
- 检查 / Checks: lint ✓, typecheck ✓, test ✓
- 发布决定 / Release decision: **直接上线 / auto** — small bug fix in afterschool; 2 file(s), 17 line(s) (limits 3 / 80); lint, typecheck, tests and the Tirion review passed
- 合并 / Merged into main: `5eab2f9200` · 线上 / Live: https://afterschool.aiyeban.com
- SonarQube: SonarQube quality gate OK on main at 5eab2f9

### HZ-0011 · 云溪家校信使 / Yunxi Parent Messenger · 小林

- 🚀 已直接上线 / released live · kind: bug · status: done · tries: 1
- 原因 / Why: auto release: small bug fix in notice; 3 file(s), 42 line(s) (limits 3 / 80); lint, typecheck, tests and the Tirion review passed
- 分支 / Branch: `heinzel/HZ-0011-fix-per-class-read-rate`
- 对比 / Compare: https://github.com/haodaz/heinzel/compare/main...heinzel/HZ-0011-fix-per-class-read-rate
- 预览 / Preview: https://heinzel-notice-git-heinzel-hz-0011-fix-per-clas-c0cf25-elodie1.vercel.app
- 检查 / Checks: lint ✓, typecheck ✓, test ✓
- 发布决定 / Release decision: **直接上线 / auto** — small bug fix in notice; 3 file(s), 42 line(s) (limits 3 / 80); lint, typecheck, tests and the Tirion review passed
- 合并 / Merged into main: `26963e188d` · 线上 / Live: https://notice.aiyeban.com
- SonarQube: SonarQube quality gate OK on main at 26963e1

### HZ-0012 · 云溪课后伙伴 / Yunxi After-school Buddy · Mei

- ❌ 没做成 / failed · kind: bug · status: done · tries: 2
- 原因 / Why: checks failed twice: The brief says a full course must never be offered or accepted, and that if a signup handler lives in demo-afterschool/ it must reject a sign-up when seats left is 0 or fewer. The review itself says `addSignup` and `SignupForm` are in that folder and still save a signup for a full slot. This happens when opening `/signup?slot=<full slot>` directly or picking the slot in the form's dropdown. Make `addSignup` and `SignupForm` use `canSignUp` and refuse a full slot, with a clear message in the form; Add a test showing that signing up for a full slot (for example capacity 10 with 10 or more enrolled) is rejected. The brief requires this once the handler is changed. The test must fail on the old code and pass on the new code.; The review could not run the new tests against the old code. It only checked by reading `origin/main` that they would fail. Please confirm the new tests fail on the old code, for example by stashing the `lib/courses.ts` change and running `vitest`.; Do not touch the data, the weekday filter or the wording for courses that still have seats. The current change respects this, so keep it that way.
- 分支 / Branch: `heinzel/HZ-0012-show-full-and-hide-sign`
- 对比 / Compare: https://github.com/haodaz/heinzel/compare/main...heinzel/HZ-0012-show-full-and-hide-sign
- 预览 / Preview: https://heinzel-afterschool-git-heinzel-hz-0012-show-fu-a2be65-elodie1.vercel.app
- 检查 / Checks: lint ✓, typecheck ✓, test ✓
- SonarQube: SonarQube has no analysis for this branch (branch/PR analysis needs a paid plan); main is OK. Sonar on main after merge is the final gate.

### HZ-0013 · 云溪家校信使 / Yunxi Parent Messenger · Kai

- 🙋 等你 / needs you · kind: iteration · status: needs_you
- 原因 / Why: Yunxi Parent Messenger would get a new second reminder the next morning for unread parents, which changes the decided one-reminder rule and needs Hao Dazhuang's decision before anything is built.
