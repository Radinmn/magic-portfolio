import { about } from "@/resources";
import { getPosts } from "@/utils/utils";

const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** All projects, newest first. */
export function getProjects() {
  return getPosts(["src", "app", "work", "projects"]).sort(
    (a, b) =>
      new Date(b.metadata.publishedAt).getTime() - new Date(a.metadata.publishedAt).getTime(),
  );
}

export type Project = ReturnType<typeof getProjects>[number];

/** The matching entry in the About page's experience list, found by project name. */
export function getExperience(title: string) {
  const name = normalize(title);
  return name
    ? about.work.experiences.find((experience) => normalize(experience.role).includes(name))
    : undefined;
}

/** The project page for an experience entry, if there is one. */
export function getProjectForExperience(role: string) {
  const normalizedRole = normalize(role);
  return getProjects().find((project) => {
    const name = normalize(project.metadata.title);
    return name !== "" && normalizedRole.includes(name);
  });
}
