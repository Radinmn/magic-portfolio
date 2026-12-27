import { themeViews } from "@/themes";
import { getActiveTheme } from "@/themes/active";

export default async function NotFoundPage() {
  const theme = await getActiveTheme();
  const { NotFound } = themeViews[theme.id];

  return <NotFound />;
}
