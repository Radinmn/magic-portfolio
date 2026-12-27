import { work } from "@/resources";
import { themeViews } from "@/themes";
import { getActiveTheme } from "@/themes/active";
import { pageMetadata } from "@/utils/metadata";
import { requireRoute } from "@/utils/requireRoute";

export const metadata = pageMetadata(work);

export default async function WorkPage() {
  requireRoute("/work");

  const theme = await getActiveTheme();
  const { Work } = themeViews[theme.id];

  return <Work />;
}
