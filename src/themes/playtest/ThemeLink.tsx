import Link from "next/link";
import type { AnchorHTMLAttributes } from "react";

type ThemeLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

/**
 * A link that opens other sites in a new tab.
 * The "button" class opts out of Once UI's global link colours, so the theme can set its own.
 */
export function ThemeLink({ href, className = "", children, ...props }: ThemeLinkProps) {
  const classes = `button ${className}`;

  if (href.startsWith("/")) {
    return (
      <Link href={href} className={classes} {...props}>
        {children}
      </Link>
    );
  }

  const newTab = href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {};
  return (
    <a href={href} className={classes} {...newTab} {...props}>
      {children}
    </a>
  );
}
