"use client";

import type { CSSProperties } from "react";
import { projectById } from "@/lib/projects";
import { projectOf } from "@/lib/requestProject";
import type { IntakeRequest } from "@/lib/types";
import { useLanguage } from "./LanguageProvider";

/** The small coloured tag naming a request's product (nothing for older requests without one). */
export function ProjectTag({ request }: Readonly<{ request: Pick<IntakeRequest, "projectId" | "text"> }>) {
  const { locale } = useLanguage();
  const id = projectOf(request);
  if (id === null) return null;
  const project = projectById(id);
  return (
    <span className="project-tag" style={{ "--tag": project.color } as CSSProperties} title={project.name[locale]}>
      {project.short[locale]}
    </span>
  );
}
