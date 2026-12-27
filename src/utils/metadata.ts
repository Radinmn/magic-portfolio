import { baseURL } from "@/resources";
import { Meta } from "@once-ui-system/core";
import type { Metadata } from "next";

type PageMetadata = {
  title: string;
  description: string;
  path: string;
  image?: string;
};

/** Page title, link preview and canonical address. Without an image, a preview is generated from the title. */
export function pageMetadata({ title, description, path, image }: PageMetadata): Metadata {
  return {
    ...Meta.generate({
      title,
      description,
      baseURL,
      path,
      image: image || `/api/og/generate?title=${encodeURIComponent(title)}`,
    }),
    // The same site answers on more than one vercel.app address, so say which one counts.
    alternates: { canonical: path },
  };
}
