# Heinzel demo app: 云溪课后服务报名 / Yunxi After-school Sign-up

A small after-school sign-up app on fictional data for the schools of the fictional Yunxi District Education
Bureau, one of the products the Heinzel night crew works on (deployed at afterschool.aiyeban.com). It has a few
planted problems for the crew to find; see [PLANTED.md](PLANTED.md).

- **Data:** `data/courses.json` holds 8 schools and 40 courses (art, coding, football, choir, homework club, go,
  calligraphy, science lab), five per school, each with a teacher, room, grade range, fee and one or two weekly time
  slots with capacity and pupils already signed up. `npm run generate-data` rebuilds it from a fixed seed. No
  database, no login, no AI at runtime.
- **Pages:** `/courses` lists the courses by school, grade and weekday with the seats left per slot;
  `/signup?slot=<id>` signs a child up (name, grade, slot), kept in this browser (localStorage); `/mine` lists the
  sign-ups made in this browser, with cancel.
- **Feedback:** "提需求 / Send feedback" in the header and the footer opens
  `https://www.aiyeban.com/inbox?from=<current page URL>`, like every Yunxi demo product.
- **Languages:** all UI strings live in `lib/i18n/dictionary.ts` (en + zh). The choice is saved in a cookie; without
  one, the app is in Chinese.
- **China-friendly:** no web fonts, CDNs or third-party scripts.

## Commands

```sh
npm install
npm run dev        # http://localhost:3000
npm run lint && npm run typecheck && npm test && npm run build
```
