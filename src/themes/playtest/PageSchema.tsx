import { about, baseURL, person } from "@/resources";
import { Schema } from "@once-ui-system/core";

type PageSchemaProps = { page: { title: string; description: string; path: string } };

/** Describes the page to search engines. */
export function PageSchema({ page }: PageSchemaProps) {
  return (
    <Schema
      as="webPage"
      baseURL={baseURL}
      path={page.path}
      title={page.title}
      description={page.description}
      image={`/api/og/generate?title=${encodeURIComponent(page.title)}`}
      author={{
        name: person.name,
        url: `${baseURL}${about.path}`,
        image: `${baseURL}${person.avatar}`,
      }}
    />
  );
}
