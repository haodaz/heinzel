import { AccountSignInForm } from "@/components/AccountSignInForm";
import { AppHeader } from "@/components/AppHeader";
import { TeamCodeForm } from "@/components/TeamCodeForm";
import { FEEDBACK_SOURCE_PARAM, parseFeedbackSource, type SearchParamsProps } from "@/lib/feedbackSource";

export default async function Home({ searchParams }: Readonly<SearchParamsProps>) {
  const source = parseFeedbackSource((await searchParams)[FEEDBACK_SOURCE_PARAM]);
  return (
    <>
      <AppHeader />
      <main className="app-main gate-page">
        <TeamCodeForm source={source} />
        <AccountSignInForm source={source} />
      </main>
    </>
  );
}
