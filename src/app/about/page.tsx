import { about } from "@/resources";
import { themeViews } from "@/themes";
import { getActiveTheme } from "@/themes/active";
import { pageMetadata } from "@/utils/metadata";
import { requireRoute } from "@/utils/requireRoute";

export const metadata = pageMetadata(about);

export default async function AboutPage() {
  requireRoute("/about");

  const theme = await getActiveTheme();
  const { About } = themeViews[theme.id];

  return <About />;
}
