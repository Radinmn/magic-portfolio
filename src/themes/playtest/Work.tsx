import { work } from "@/resources";
import { getExperience, getProjects } from "@/utils/projects";
import Image from "next/image";
import { PageSchema } from "./PageSchema";
import { ThemeLink } from "./ThemeLink";
import styles from "./Work.module.scss";
import { getRoom } from "./rooms";

export function Work() {
  return (
    <>
      <PageSchema page={work} />
      <h1 className={styles.title}>{work.label}</h1>
      <ul className={styles.list}>
        {getProjects().map((project, index) => {
          const { title, summary, tags } = project.metadata;
          const { image, imageStyle, kind, style } = getRoom(project);
          const timeframe = getExperience(title)?.timeframe;

          return (
            <li key={project.slug}>
              <ThemeLink href={`/work/${project.slug}`} className={styles.row} style={style}>
                <span className={styles.text}>
                  <span className={styles.name}>{title}</span>
                  <span className={styles.summary}>{summary}</span>
                  <span className={styles.facts}>
                    {[kind, timeframe].filter(Boolean).join(", ")}
                    {tags?.length ? <span>Built with {tags.join(", ")}</span> : null}
                  </span>
                </span>
                {image && (
                  <span className={styles.image}>
                    <Image
                      src={image}
                      alt=""
                      fill
                      style={imageStyle}
                      priority={index === 0}
                      sizes="(max-width: 768px) 100vw, 40vw"
                    />
                  </span>
                )}
              </ThemeLink>
            </li>
          );
        })}
      </ul>
    </>
  );
}
