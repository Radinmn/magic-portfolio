import { home } from "@/resources";
import { themeViews } from "@/themes";
import { getActiveTheme } from "@/themes/active";
import { pageMetadata } from "@/utils/metadata";

export const metadata = pageMetadata(home);

export default async function HomePage() {
  const theme = await getActiveTheme();
  const { Home } = themeViews[theme.id];

  return <Home />;
}
