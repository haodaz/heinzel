import { notFound } from "next/navigation";
import { ProjectView } from "@/components/pages/ProjectsView";
import { parseProjectParam } from "@/lib/projectPages";

/** One product's page: its introduction, the way to the product and everything related to it ("other" has none). */
export default async function ProjectPage({ params }: Readonly<{ params: Promise<{ id: string }> }>) {
  const id = parseProjectParam((await params).id);
  if (id === null) notFound();
  return <ProjectView id={id} />;
}
