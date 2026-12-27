import { CustomMDX, ScrollToHash } from "@/components";
import { type Project as ProjectData, getProjects } from "@/utils/projects";
import type { ComponentProps, HTMLAttributes } from "react";
import { PageSchema } from "./PageSchema";
import styles from "./Project.module.scss";
import { RoomSection } from "./RoomSection";
import { Shots } from "./Shots";
import { ThemeLink } from "./ThemeLink";
import { getRoom } from "./rooms";

/** Plain elements for the write-up, styled by this theme instead of Once UI. */
const plainElements = {
  h2: (props: HTMLAttributes<HTMLHeadingElement>) => <h2 {...props} />,
  h3: (props: HTMLAttributes<HTMLHeadingElement>) => <h3 {...props} />,
  p: (props: HTMLAttributes<HTMLParagraphElement>) => <p {...props} />,
  ul: (props: HTMLAttributes<HTMLUListElement>) => <ul {...props} />,
  ol: (props: HTMLAttributes<HTMLOListElement>) => <ol {...props} />,
  li: (props: HTMLAttributes<HTMLLIElement>) => <li {...props} />,
} as unknown as ComponentProps<typeof CustomMDX>["components"];

export function Project({ project }: { project: ProjectData }) {
  const projects = getProjects();
  const index = projects.findIndex((item) => item.slug === project.slug);
  const next = projects[(index + 1) % projects.length];
  const { title, summary, images } = project.metadata;

  return (
    <article>
      <PageSchema page={{ title, description: summary, path: `/work/${project.slug}` }} />
      <RoomSection project={project} ownPage />

      <div className={styles.story}>
        <CustomMDX source={project.content} components={plainElements} />
      </div>

      {images.length > 0 && <Shots images={images} title={title} />}

      {next && next.slug !== project.slug && (
        <ThemeLink href={`/work/${next.slug}`} className={styles.next} style={getRoom(next).style}>
          <span>Next project</span>
          <span className={styles.nextTitle}>{next.metadata.title}</span>
        </ThemeLink>
      )}
      <ScrollToHash />
    </article>
  );
}
