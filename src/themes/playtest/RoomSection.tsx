import { getExperience } from "@/utils/projects";
import type { Project } from "@/utils/projects";
import Image from "next/image";
import styles from "./RoomSection.module.scss";
import { ThemeLink } from "./ThemeLink";
import { getRoom } from "./rooms";

type RoomSectionProps = {
  project: Project;
  /** Puts the toy on the left */
  flipped?: boolean;
  /** True on the project's own page, where the title is the page heading */
  ownPage?: boolean;
};

/** One project in its own colours: what it is on one side, its toy on the other. */
export function RoomSection({ project, flipped = false, ownPage = false }: RoomSectionProps) {
  const { title, summary, images, tags, link } = project.metadata;
  const { Toy, image, kind, style } = getRoom(project);
  const experience = getExperience(title);
  const role = experience?.role.split(" — ")[0];
  const Title = ownPage ? "h1" : "h2";

  const facts = [
    { term: "Role", detail: role },
    { term: "When", detail: experience?.timeframe },
    { term: "Built with", detail: tags?.join(", ") },
  ].filter((fact) => fact.detail);

  return (
    <section
      id={project.slug}
      className={styles.room}
      style={style}
      data-flipped={flipped}
      data-own-page={ownPage}
    >
      <div className={styles.info}>
        <Title className={styles.title}>{title}</Title>
        <p className={styles.summary}>{summary}</p>

        <dl className={styles.facts}>
          {facts.map((fact) => (
            <div key={fact.term}>
              <dt>{fact.term}</dt>
              <dd>{fact.detail}</dd>
            </div>
          ))}
        </dl>

        {(!ownPage || link) && (
          <div className={styles.actions}>
            {!ownPage && (
              <ThemeLink href={`/work/${project.slug}`} className={styles.primary}>
                See the project
              </ThemeLink>
            )}
            {link && (
              <ThemeLink href={link} className={ownPage ? styles.primary : styles.secondary}>
                Play the full version
              </ThemeLink>
            )}
          </div>
        )}
      </div>

      <div className={styles.stage}>
        {Toy ? (
          <Toy />
        ) : (
          image && (
            <Image
              src={image}
              alt={`${title}, ${kind.toLowerCase()}`}
              fill
              sizes="(max-width: 960px) 100vw, 60vw"
            />
          )
        )}
      </div>
    </section>
  );
}
