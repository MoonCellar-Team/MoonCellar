import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import mongoose, {
  type FilterQuery,
  type Model,
  type PipelineStage,
} from "mongoose";
import {
  ADULT_THEME_NAME,
  type IAdminArticle,
  type IAdminArticleListItem,
  type IArticle,
  type IArticleArchive,
  type IArticleGame,
  type IArticleListItem,
  type IArticleType,
  type IGetAdminArticlesQuery,
  type IGetAdminArticlesResponse,
  type IGetArticleSlugsResponse,
  type IGetArticlesQuery,
  type IGetArticlesResponse,
  type ISaveArticleRequest,
} from "@mooncellar/schemas";
import { CommentReport } from "../../comments/schemas/comment-report.schema";
import { CommentVote } from "../../comments/schemas/comment-vote.schema";
import { GameComment } from "../../comments/schemas/game-comment.schema";
import { Game } from "../../games/schemas/game.schema";
import { IndexNowService } from "../../indexnow/indexnow.service";
import { NotificationsService } from "../../notifications/services/notifications.service";
import { User } from "../../user/schemas/user.schema";
import { Article } from "../schemas/article.schema";
import { ArticleView } from "../schemas/article-view.schema";
import { FRONT_URL } from "../../../shared/constants";
import { setPagination } from "../../../shared/pagination";
import { getS3CdnUrl } from "../../../shared/s3";
import { sanitizeRichText } from "../../../shared/utils/rich-text.utils";
import {
  escapeRegExp,
  toIsoString,
  toObjectId,
} from "../../collections/utils/collections.utils";
import { isDuplicateKeyError } from "../../comments/utils/community.utils";
import {
  buildArticleArchive,
  countReadingMinutes,
  getArticleVisitorKey,
  getPublishedRange,
  type IArticleVisitor,
  slugifyArticleTitle,
} from "../utils/articles.utils";

interface IAggregatedGame {
  _id: mongoose.Types.ObjectId;
  slug: string;
  name: string;
  cover?: string | null;
  artwork?: string | null;
  first_release?: number | null;
  themes?: string[];
  genres?: string[];
  averageRating?: number | null;
  ratingsCount?: number;
  companies?: { name?: string; developer?: boolean }[];
}

type IAggregatedArticle = Omit<Article, "content"> & {
  _id: mongoose.Types.ObjectId;
  content?: string;
  games?: IAggregatedGame[];
  relatedGames?: IAggregatedGame[];
  authors?: {
    _id: mongoose.Types.ObjectId;
    userName: string;
    avatar?: string;
  }[];
};

const PUBLISHED: FilterQuery<Article> = { status: "published" };

@Injectable()
export class ArticlesService {
  constructor(
    @InjectModel(Article.name) private readonly articleModel: Model<Article>,
    @InjectModel(ArticleView.name)
    private readonly viewModel: Model<ArticleView>,
    @InjectModel(Game.name) private readonly gameModel: Model<Game>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(GameComment.name)
    private readonly commentModel: Model<GameComment>,
    @InjectModel(CommentVote.name)
    private readonly voteModel: Model<CommentVote>,
    @InjectModel(CommentReport.name)
    private readonly reportModel: Model<CommentReport>,
    private readonly notifications: NotificationsService,
    private readonly indexNow: IndexNowService
  ) {}

  private presentationStages(): PipelineStage.FacetPipelineStage[] {
    return [
      {
        $lookup: {
          from: this.gameModel.collection.name,
          let: { gameId: "$gameId" },
          pipeline: [
            { $match: { $expr: { $eq: ["$_id", "$$gameId"] } } },
            {
              $project: {
                slug: 1,
                name: 1,
                cover: 1,
                first_release: 1,
                themes: 1,
                genres: 1,
                averageRating: 1,
                ratingsCount: 1,
                companies: 1,
                artwork: {
                  $ifNull: [
                    { $first: "$artworks" },
                    { $first: "$screenshots" },
                  ],
                },
              },
            },
          ],
          as: "games",
        },
      },
      {
        $lookup: {
          from: this.gameModel.collection.name,
          let: { gameIds: { $ifNull: ["$gameIds", []] } },
          pipeline: [
            { $match: { $expr: { $in: ["$_id", "$$gameIds"] } } },
            {
              $project: {
                slug: 1,
                name: 1,
                cover: 1,
                first_release: 1,
                themes: 1,
                genres: 1,
                averageRating: 1,
                ratingsCount: 1,
                companies: 1,
                artwork: {
                  $ifNull: [
                    { $first: "$artworks" },
                    { $first: "$screenshots" },
                  ],
                },
              },
            },
          ],
          as: "relatedGames",
        },
      },
      {
        $lookup: {
          from: this.userModel.collection.name,
          let: { authorId: "$authorId" },
          pipeline: [
            { $match: { $expr: { $eq: ["$_id", "$$authorId"] } } },
            { $project: { userName: 1, avatar: 1 } },
          ],
          as: "authors",
        },
      },
    ];
  }

  private toListItem(doc: IAggregatedArticle): IArticleListItem {
    const game = doc.games?.[0];
    const author = doc.authors?.[0];

    return {
      _id: doc._id.toString(),
      slug: doc.slug,
      type: doc.type,
      status: doc.status,
      title: doc.title,
      summary: doc.summary ?? "",
      image: doc.image ?? null,
      game: game ? this.toArticleGame(game) : null,
      author: author
        ? {
            _id: author._id.toString(),
            userName: author.userName,
            ...(author.avatar ? { avatar: author.avatar } : {}),
          }
        : null,
      readingMinutes: doc.readingMinutes ?? 1,
      publishedAt: doc.publishedAt ? toIsoString(doc.publishedAt) : null,
      createdAt: toIsoString(doc.createdAt),
      updatedAt: toIsoString(doc.updatedAt),
    };
  }

  private toArticleGame(game: IAggregatedGame): IArticleGame {
    return {
      _id: game._id.toString(),
      slug: game.slug,
      name: game.name,
      cover: game.cover ?? null,
      artwork: game.artwork ?? null,
      year: game.first_release
        ? new Date(game.first_release * 1000).getUTCFullYear()
        : null,
      isAdult: !!game.themes?.includes(ADULT_THEME_NAME),
      genres: game.genres ?? [],
      averageRating: game.averageRating ?? null,
      ratingsCount: game.ratingsCount ?? 0,
      developer: game.companies?.find((company) => company.developer)?.name ?? null,
    };
  }

  private toArticle(doc: IAggregatedArticle): IArticle {
    const related = new Map(
      (doc.relatedGames ?? []).map((game) => [game._id.toString(), game])
    );

    return {
      ...this.toListItem(doc),
      games: (doc.gameIds ?? []).flatMap((id) => {
        const game = related.get(id.toString());

        return game ? [this.toArticleGame(game)] : [];
      }),
      content: doc.content ?? "",
    };
  }

  private toAdminListItem(doc: IAggregatedArticle): IAdminArticleListItem {
    return { ...this.toListItem(doc), views: doc.views ?? 0 };
  }

  private async findOne(match: FilterQuery<Article>) {
    const [doc] = await this.articleModel.aggregate<IAggregatedArticle>([
      { $match: match },
      { $limit: 1 },
      ...this.presentationStages(),
    ]);

    return doc ?? null;
  }

  async getArticles(query: IGetArticlesQuery): Promise<IGetArticlesResponse> {
    const match: FilterQuery<Article> = { ...PUBLISHED };

    if (query.year)
      match.publishedAt = getPublishedRange(query.year, query.month);
    if (query.game) match.gameId = toObjectId(query.game, "game id");

    const typeMatch = query.type ? [{ $match: { type: query.type } }] : [];
    const [result] = await this.articleModel.aggregate<{
      counts: { _id: IArticleType; count: number }[];
      total: { count: number }[];
      results: IAggregatedArticle[];
    }>([
      { $match: match },
      {
        $facet: {
          counts: [{ $group: { _id: "$type", count: { $sum: 1 } } }],
          total: [...typeMatch, { $count: "count" }],
          results: [
            ...typeMatch,
            { $sort: { publishedAt: -1, _id: -1 } },
            ...(setPagination(
              query.page,
              query.take
            ) as PipelineStage.FacetPipelineStage[]),
            { $project: { content: 0 } },
            ...this.presentationStages(),
          ],
        },
      },
    ]);

    const countOf = (type: IArticleType) =>
      result?.counts.find((row) => row._id === type)?.count ?? 0;

    return {
      results: (result?.results ?? []).map((doc) => this.toListItem(doc)),
      total: result?.total[0]?.count ?? 0,
      counts: {
        all: countOf("news") + countOf("game"),
        news: countOf("news"),
        game: countOf("game"),
      },
    };
  }

  async getArchive(): Promise<IArticleArchive> {
    const rows = await this.articleModel.aggregate<{
      _id: { year: number; month: number };
      count: number;
    }>([
      { $match: { ...PUBLISHED, publishedAt: { $ne: null } } },
      {
        $group: {
          _id: {
            year: { $year: "$publishedAt" },
            month: { $month: "$publishedAt" },
          },
          count: { $sum: 1 },
        },
      },
    ]);

    return buildArticleArchive(
      rows.map((row) => ({
        year: row._id.year,
        month: row._id.month,
        count: row.count,
      }))
    );
  }

  async getSlugs(): Promise<IGetArticleSlugsResponse> {
    const docs = await this.articleModel
      .find(PUBLISHED)
      .select("slug updatedAt")
      .sort({ publishedAt: -1 })
      .lean();

    return docs.map((doc) => ({
      slug: doc.slug,
      updatedAt: toIsoString(doc.updatedAt),
    }));
  }

  async getBySlug(slug: string): Promise<IArticle> {
    const doc = await this.findOne({ ...PUBLISHED, slug });

    if (!doc) throw new NotFoundException("The post was not found");

    return this.toArticle(doc);
  }

  async registerView(id: string, visitor: IArticleVisitor) {
    const articleId = toObjectId(id, "post id");

    if (!(await this.articleModel.exists({ ...PUBLISHED, _id: articleId }))) {
      throw new NotFoundException("The post was not found");
    }

    const key = getArticleVisitorKey(visitor);

    if (!key) return;

    try {
      const { upsertedCount } = await this.viewModel.updateOne(
        { articleId, visitor: key },
        { $setOnInsert: { createdAt: new Date() } },
        { upsert: true }
      );

      if (!upsertedCount) return;
    } catch (error) {
      if (isDuplicateKeyError(error)) return;

      throw error;
    }

    await this.articleModel.updateOne(
      { _id: articleId },
      { $inc: { views: 1 } },
      { timestamps: false }
    );
  }

  async getAdminArticles(
    query: IGetAdminArticlesQuery
  ): Promise<IGetAdminArticlesResponse> {
    const match: FilterQuery<Article> = query.status
      ? { status: query.status }
      : {};
    const [results, total] = await Promise.all([
      this.articleModel.aggregate<IAggregatedArticle>([
        { $match: match },
        { $sort: { updatedAt: -1, _id: -1 } },
        ...setPagination(query.page, query.take),
        { $project: { content: 0 } },
        ...this.presentationStages(),
      ]),
      this.articleModel.countDocuments(match),
    ]);

    return {
      results: results.map((doc) => this.toAdminListItem(doc)),
      total,
    };
  }

  async getAdminArticle(id: string): Promise<IAdminArticle> {
    const doc = await this.findOne({ _id: toObjectId(id, "post id") });

    if (!doc) throw new NotFoundException("The post was not found");

    return { ...this.toArticle(doc), views: doc.views ?? 0 };
  }

  private async findFreeSlug(
    title: string,
    exceptId?: mongoose.Types.ObjectId
  ) {
    const base = slugifyArticleTitle(title);
    const taken = await this.articleModel
      .find({
        slug: { $regex: `^${escapeRegExp(base)}(-\\d+)?$` },
        ...(exceptId ? { _id: { $ne: exceptId } } : {}),
      })
      .select("slug")
      .lean();
    const used = new Set(taken.map((article) => article.slug));

    if (!used.has(base)) return base;

    let suffix = 2;

    while (used.has(`${base}-${suffix}`)) suffix += 1;

    return `${base}-${suffix}`;
  }

  private async resolveGameIds(
    ids: string[],
    mainGameId: mongoose.Types.ObjectId | null
  ) {
    const mainId = mainGameId?.toString();
    const unique = [...new Set(ids)].filter((id) => id !== mainId);

    if (!unique.length) return [];

    const objectIds = unique.map((id) => toObjectId(id, "game id"));
    const found = await this.gameModel.countDocuments({
      _id: { $in: objectIds },
    });

    if (found !== objectIds.length) {
      throw new BadRequestException(
        "One of the games was not found in the catalogue"
      );
    }

    return objectIds;
  }

  private async prepare(dto: ISaveArticleRequest) {
    const content = sanitizeRichText(dto.content, { embeds: true }) ?? "";

    if (dto.status === "published" && !content) {
      throw new BadRequestException(
        "Write the text before publishing the post"
      );
    }

    if (dto.image && !dto.image.startsWith(`${getS3CdnUrl()}/`)) {
      throw new BadRequestException(
        "Upload the image to MoonCellar instead of linking it"
      );
    }

    const gameId =
      dto.type === "game" && dto.gameId
        ? toObjectId(dto.gameId, "game id")
        : null;

    if (dto.type === "game" && !gameId) {
      throw new BadRequestException("Pick the game this article is about");
    }

    if (gameId && !(await this.gameModel.exists({ _id: gameId }))) {
      throw new BadRequestException("The game was not found in the catalogue");
    }

    const gameIds = await this.resolveGameIds(dto.gameIds ?? [], gameId);

    return {
      type: dto.type,
      status: dto.status,
      title: dto.title,
      summary: dto.summary,
      image: dto.image,
      content,
      gameId,
      gameIds,
      readingMinutes: countReadingMinutes(content),
    };
  }

  async create(dto: ISaveArticleRequest, authorId: mongoose.Types.ObjectId) {
    const fields = await this.prepare(dto);
    const created = await this.articleModel.create({
      ...fields,
      slug: await this.findFreeSlug(dto.title),
      authorId,
      publishedAt: dto.status === "published" ? new Date() : null,
    });

    if (fields.status === "published") {
      this.indexNow.submitUrl(`${FRONT_URL}/news/${created.slug}`);
    }

    return this.getAdminArticle(created._id.toString());
  }

  async update(id: string, dto: ISaveArticleRequest) {
    const _id = toObjectId(id, "post id");
    const existing = await this.articleModel
      .findById(_id)
      .select("publishedAt slug")
      .lean();

    if (!existing) throw new NotFoundException("The post was not found");

    const fields = await this.prepare(dto);
    const slug = existing.publishedAt
      ? existing.slug
      : await this.findFreeSlug(dto.title, _id);

    await this.articleModel.updateOne(
      { _id },
      {
        $set: {
          ...fields,
          slug,
          publishedAt:
            existing.publishedAt ??
            (dto.status === "published" ? new Date() : null),
        },
      }
    );

    if (fields.status === "published") {
      this.indexNow.submitUrl(`${FRONT_URL}/news/${slug}`);
    }

    return this.getAdminArticle(id);
  }

  async remove(id: string) {
    const _id = toObjectId(id, "post id");
    const { deletedCount } = await this.articleModel.deleteOne({ _id });

    if (!deletedCount) throw new NotFoundException("The post was not found");

    await this.removeComments(_id);
  }

  private async removeComments(articleId: mongoose.Types.ObjectId) {
    const commentIds: mongoose.Types.ObjectId[] =
      await this.commentModel.distinct("_id", { articleId });

    if (!commentIds.length) return;

    await Promise.all([
      this.commentModel.deleteMany({ _id: { $in: commentIds } }),
      this.voteModel.deleteMany({
        target: "comment",
        targetId: { $in: commentIds },
      }),
      this.reportModel.deleteMany({ commentId: { $in: commentIds } }),
    ]);

    commentIds.forEach(
      (commentId) => void this.notifications.removeBySubject(commentId)
    );
  }
}
