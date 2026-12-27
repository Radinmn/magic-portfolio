import { work } from "@/resources";
import { themeViews } from "@/themes";
import { getActiveTheme } from "@/themes/active";
import { pageMetadata } from "@/utils/metadata";
import { getProjects } from "@/utils/projects";
import { requireRoute } from "@/utils/requireRoute";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return getProjects().map((project) => ({ slug: project.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const project = getProjects().find((item) => item.slug === slug);

  if (!project) return {};

  return pageMetadata({
    title: project.metadata.title,
    description: project.metadata.summary,
    image: project.metadata.image,
    path: `${work.path}/${project.slug}`,
  });
}

export default async function ProjectPage({ params }: Props) {
  requireRoute("/work");

  const { slug } = await params;
  const project = getProjects().find((item) => item.slug === slug);

  if (!project) notFound();

  const theme = await getActiveTheme();
  const { Project } = themeViews[theme.id];

  return <Project project={project} />;
}
