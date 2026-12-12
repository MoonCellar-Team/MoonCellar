"use client";

import { FC } from "react";
import Image from "next/image";
import Link from "next/link";
import { IArticleListItem } from "@mooncellar/schemas";
import {
  ARTICLE_TYPE_LABELS,
  formatArticleDate,
  getArticleHref,
} from "@/src/lib/entities/article/model";
import { useHideAdult } from "@/src/lib/shared/hooks/useHideAdult";
import { Box } from "@/src/lib/shared/ui/Box";
import { getArticleImage } from "@/src/lib/entities/article/model";
import styles from "./ArticleTeasers.module.scss";

interface IArticleTeasersProps {
  articles: IArticleListItem[];
  className?: string;
}

export const ArticleTeasers: FC<IArticleTeasersProps> = ({
  articles,
  className,
}) => {
  const isHideAdult = useHideAdult();

  return (
    <Box
      className={className}
      title="More from News"
      isTitleStart
      contentStyle={{ padding: "var(--padding-x3)" }}
    >
      <ul className={styles.list}>
        {articles.map((article) => {
          const image = getArticleImage(article, isHideAdult);

          return (
            <li key={article._id} className={styles.teaser}>
              <Link
                href={getArticleHref(article.slug)}
                className={styles.teaser__link}
              >
                <span className={styles.teaser__banner}>
                  {image ? (
                    <Image
                      src={image}
                      alt=""
                      fill
                      sizes="(max-width: 1180px) 100vw, 420px"
                    />
                  ) : null}
                </span>
                <span className={styles.teaser__body}>
                  <span className={styles.teaser__kind}>
                    {ARTICLE_TYPE_LABELS[article.type]}
                  </span>
                  <span className={styles.teaser__title}>{article.title}</span>
                  <span className={styles.teaser__summary}>
                    {article.summary}
                  </span>
                  <time className={styles.teaser__date}>
                    {formatArticleDate(article.publishedAt)}
                  </time>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Box>
  );
};
