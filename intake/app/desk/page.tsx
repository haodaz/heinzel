import { DeskView } from "@/components/desk/DeskView";
import { FEEDBACK_SOURCE_PARAM, parseFeedbackSource, type SearchParamsProps } from "@/lib/feedbackSource";

/** The request desk: talk to the reception elf (?from= the product page, ?topic=message to leave 好大壮 a message). */
export default async function DeskPage({ searchParams }: Readonly<SearchParamsProps>) {
  const params = await searchParams;
  return <DeskView source={parseFeedbackSource(params[FEEDBACK_SOURCE_PARAM])} topic={params.topic === "message" ? "message" : null} />;
}
