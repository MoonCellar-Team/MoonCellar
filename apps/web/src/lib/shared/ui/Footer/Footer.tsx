import { FC } from "react";
import Link from "next/link";
import classNames from "classnames";
import { Box } from "../Box";
import styles from "./Footer.module.scss";

export interface IFooterLink {
  name: string;
  href: string;
}

interface IFooterProps {
  copyright: string;
  links: IFooterLink[];
  sourcesLabel: string;
  sources: IFooterLink[];
  className?: string;
}

export const Footer: FC<IFooterProps> = ({
  copyright,
  links,
  sourcesLabel,
  sources,
  className,
}) => (
  <footer className={classNames(styles.footer, className)} aria-label="Site footer">
    <Box
      contentStyle={{
        padding: "var(--padding-x3) var(--footer-padding-inline)",
      }}
    >
      <div className={styles.footer__row}>
        <div className={styles.footer__left}>
          <p className={styles.footer__copy}>{copyright}</p>
          {links.length > 0 && (
            <nav className={styles.footer__links} aria-label="Footer links">
              {links.map(({ name, href }) => (
                <Link
                  key={href}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.footer__link}
                >
                  {name}
                </Link>
              ))}
            </nav>
          )}
        </div>
        {sources.length > 0 && (
          <p className={styles.footer__sources}>
            <span className={styles.footer__label}>{sourcesLabel}</span>{" "}
            {sources.map(({ name, href }, index) => (
              <span key={href}>
                {index > 0 && (index === sources.length - 1 ? " and " : ", ")}
                <Link
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.footer__link}
                >
                  {name}
                </Link>
              </span>
            ))}
          </p>
        )}
      </div>
    </Box>
  </footer>
);
