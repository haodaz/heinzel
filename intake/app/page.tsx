import { AppHeader } from "@/components/AppHeader";
import { GateCard } from "@/components/GateCard";
import { FEEDBACK_SOURCE_PARAM, parseFeedbackSource, type SearchParamsProps } from "@/lib/feedbackSource";

export default async function Home({ searchParams }: Readonly<SearchParamsProps>) {
  const source = parseFeedbackSource((await searchParams)[FEEDBACK_SOURCE_PARAM]);
  return (
    <>
      <AppHeader />
      <main className="app-main gate-page">
        <GateCard source={source} />
      </main>
    </>
  );
}
