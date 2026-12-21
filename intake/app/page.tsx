import { TeamCodeForm } from "@/components/TeamCodeForm";
import { FEEDBACK_SOURCE_PARAM, parseFeedbackSource, type SearchParamsProps } from "@/lib/feedbackSource";

export default async function Home({ searchParams }: Readonly<SearchParamsProps>) {
  const source = parseFeedbackSource((await searchParams)[FEEDBACK_SOURCE_PARAM]);
  return (
    <main className="app-main">
      <TeamCodeForm source={source} />
    </main>
  );
}
