import { getI18n } from "@/lib/i18n/server";

export default async function HomePage() {
  const { t } = await getI18n();

  return (
    <>
      <h1>{t("homeTitle")}</h1>
      <p className="lead">{t("appTagline")}</p>
    </>
  );
}
