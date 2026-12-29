import { about, home, person } from "@/resources";
import { getProjects } from "@/utils/projects";
import Image from "next/image";
import { FlexText } from "./FlexText";
import styles from "./Home.module.scss";
import { PageSchema } from "./PageSchema";
import { RoomSection } from "./RoomSection";
import { ThemeLink } from "./ThemeLink";
import { getRoom } from "./rooms";
import { splitLines, toText } from "./text";

export function Home() {
  const projects = getProjects();
  const headline = toText(home.headline);

  return (
    <>
      <PageSchema page={home} />

      <section className={styles.hero}>
        <h1 className={styles.headline}>
          <span className={styles.spoken}>{headline}</span>
          <FlexText lines={splitLines(headline, 2)} className={styles.wide} />
          <FlexText lines={splitLines(headline, 4)} className={styles.narrow} />
        </h1>
        <p className={styles.intro}>{home.subline}</p>

        <nav className={styles.doors} aria-label="Projects on this page">
          {projects.map((project, index) => {
            const { image, imageStyle, kind, style } = getRoom(project);
            return (
              <a
                key={project.slug}
                href={`#${project.slug}`}
                className={`button ${styles.door}`}
                style={style}
              >
                {image && (
                  <Image
                    src={image}
                    alt=""
                    fill
                    style={imageStyle}
                    priority={index < 4}
                    sizes="(max-width: 768px) 100vw, 50vw"
                  />
                )}
                <span className={styles.doorLabel}>
                  <span className={styles.doorTitle}>{project.metadata.title}</span>
                  <span>{kind}</span>
                </span>
              </a>
            );
          })}
        </nav>
      </section>

      {projects.map((project, index) => (
        <RoomSection key={project.slug} project={project} flipped={index % 2 === 1} />
      ))}

      <section className={styles.about}>
        <div className={styles.portrait}>
          <Image
            src={person.portrait || person.avatar}
            alt={person.name}
            fill
            sizes="(max-width: 768px) 100vw, 40vw"
          />
        </div>
        <div className={styles.aboutText}>
          <h2 className={styles.aboutTitle}>{person.role}</h2>
          <p>{about.intro.description}</p>
          <ThemeLink href={about.path} className={styles.aboutLink}>
            Experience and skills
          </ThemeLink>
        </div>
      </section>
    </>
  );
}
