import { InstallButton } from "@/components/games/InstallButton";
import styles from "@/components/games/PlayPage.module.scss";
import { games } from "@/components/games/list";
import { play } from "@/resources";
import { pageMetadata } from "@/utils/metadata";
import { requireRoute } from "@/utils/requireRoute";
import { Overpass, Righteous, Saira_Stencil, Teko } from "next/font/google";
import Image from "next/image";
import Link from "next/link";

export const metadata = pageMetadata({
  title: play.title,
  description: play.description,
  path: play.path,
  image: "/images/projects/tragic-traffic/cover.jpg",
});

// Each game's name is set in the typeface of its own title screen.
const overpass = Overpass({ subsets: ["latin"], weight: "900", style: "italic", preload: false });
const teko = Teko({ subsets: ["latin"], weight: "700", preload: false });
const righteous = Righteous({ subsets: ["latin"], weight: "400", preload: false });
const saira = Saira_Stencil({
  subsets: ["latin"],
  weight: "800",
  preload: false,
  adjustFontFallback: false,
});

const fonts: Record<string, string> = {
  "tragic-traffic": overpass.className,
  "duck-hunt": teko.className,
  "harmonic-hue": righteous.className,
  mutate: saira.className,
};

export default function Play() {
  requireRoute("/play");

  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <h1>{play.label}</h1>
        <div>
          <p>{play.description}</p>
          <InstallButton />
        </div>
      </header>

      <ul className={styles.games}>
        {games.map(({ id, title, text, details, href, cover, alt }, index) => {
          const elsewhere = href.startsWith("http");
          return (
            <li key={id} className={styles.game} data-game={id}>
              <Link
                href={href}
                className="button"
                // Game pages are heavy, so wait for a click.
                prefetch={false}
                {...(elsewhere && { target: "_blank", rel: "noopener noreferrer" })}
              >
                <span className={styles.cover}>
                  <Image
                    src={cover}
                    alt={alt}
                    fill
                    priority={index === 0}
                    sizes={
                      index === 0
                        ? "(max-width: 900px) 100vw, 66vw"
                        : "(max-width: 900px) 100vw, 33vw"
                    }
                  />
                </span>
                <span className={styles.words}>
                  <span className={`${styles.name} ${fonts[id] ?? ""}`}>{title}</span>
                  <span className={styles.text}>{text}</span>
                  <span className={styles.details}>{details}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
