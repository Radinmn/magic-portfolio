import { about, person } from "@/resources";
import { getProjectForExperience } from "@/utils/projects";
import { Icon } from "@once-ui-system/core";
import Image from "next/image";
import styles from "./About.module.scss";
import { PageSchema } from "./PageSchema";
import { ThemeLink } from "./ThemeLink";

export function About() {
  const { intro, work, studies, technical } = about;

  return (
    <>
      <PageSchema page={about} />

      <section className={styles.top}>
        <div>
          <h1 className={styles.name}>{person.name}</h1>
          <p className={styles.role}>{person.role}</p>
          {intro.display && <p className={styles.intro}>{intro.description}</p>}
          <dl className={styles.facts}>
            {person.displayLocation && (
              <div>
                <dt>Based in</dt>
                <dd>{person.displayLocation}</dd>
              </div>
            )}
            {!!person.languages?.length && (
              <div>
                <dt>Speaks</dt>
                <dd>{person.languages.join(", ")}</dd>
              </div>
            )}
          </dl>
        </div>
        <div className={styles.portrait}>
          <Image
            src={person.portrait || person.avatar}
            alt={person.name}
            fill
            priority
            sizes="(max-width: 768px) 320px, 36vw"
          />
        </div>
      </section>

      {work.display && (
        <section className={styles.section}>
          <h2 className={styles.heading}>{work.title}</h2>
          <ol className={styles.jobs}>
            {work.experiences.map((experience) => {
              const project = getProjectForExperience(experience.role);
              const image = experience.images?.[0];

              return (
                <li key={experience.role} className={styles.job}>
                  <div className={styles.jobSide}>
                    <p className={styles.when}>{experience.timeframe}</p>
                    <p>{experience.company}</p>
                    {image && (
                      <span className={styles.jobImage}>
                        <Image src={image.src} alt={image.alt} fill sizes="320px" />
                      </span>
                    )}
                  </div>
                  <div>
                    <h3 className={styles.jobTitle}>{experience.role}</h3>
                    <ul className={styles.points}>
                      {experience.achievements.map((achievement, index) => (
                        // biome-ignore lint/suspicious/noArrayIndexKey: the list never changes
                        <li key={index}>{achievement}</li>
                      ))}
                    </ul>
                    {(project || experience.link) && (
                      <p className={styles.links}>
                        {project && (
                          <ThemeLink href={`/work/${project.slug}`} className={styles.link}>
                            See the project
                          </ThemeLink>
                        )}
                        {experience.link && (
                          <ThemeLink href={experience.link} className={styles.link}>
                            Play it
                          </ThemeLink>
                        )}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {technical.display && (
        <section className={styles.section}>
          <h2 className={styles.heading}>{technical.title}</h2>
          <div className={styles.skills}>
            {technical.skills.map((skill) => (
              <div key={skill.title}>
                <h3 className={styles.skillTitle}>{skill.title}</h3>
                <p>{skill.description}</p>
                <ul className={styles.tags}>
                  {skill.tags?.map((tag) => (
                    <li key={tag.name}>
                      {tag.icon && <Icon name={tag.icon} size="s" decorative />}
                      {tag.name}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {studies.display && (
        <section className={styles.section}>
          <h2 className={styles.heading}>{studies.title}</h2>
          {studies.institutions.map((institution) => (
            <div key={institution.name} className={styles.school}>
              <h3 className={styles.jobTitle}>{institution.name}</h3>
              <p>{institution.description}</p>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
