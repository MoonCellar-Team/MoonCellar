import { randomBytes } from "node:crypto";
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import {
  PLAN_ATTACHMENT_MAX_BYTES,
  PLAN_ATTACHMENT_MAX_COUNT,
  type IPlanTaskAttachment,
} from "@mooncellar/schemas";
import { S3_FOLDERS } from "../../shared/s3";
import { FileService } from "../user/services/file-upload.service";
import { Project } from "./schemas/project.schema";
import {
  ProjectPlan,
  ProjectPlanAttachment,
  ProjectPlanEvent,
} from "./schemas/project-plan.schema";
import type { IPlanActor } from "./project-plans.service";

const SAFE_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const toIso = (date: Date | string) => new Date(date).toISOString();

const cleanFileName = (name?: string) => {
  const last = (name ?? "").replace(/\\/g, "/").split("/").pop();
  const base = Array.from(last ?? "")
    .filter((char) => {
      const code = char.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join("")
    .trim();
  return (base || "file").slice(0, 255);
};

export const toPlanAttachment = (
  attachment: ProjectPlanAttachment
): IPlanTaskAttachment => ({
  id: attachment.id,
  fileName: attachment.fileName,
  contentType: attachment.contentType,
  size: attachment.size,
  isImage: attachment.isImage,
  createdAt: toIso(attachment.createdAt),
});

@Injectable()
export class PlanAttachmentsService {
  private readonly logger = new Logger(PlanAttachmentsService.name);

  constructor(
    @InjectModel(ProjectPlanAttachment.name)
    private readonly attachments: Model<ProjectPlanAttachment>,
    @InjectModel(ProjectPlan.name) private readonly plans: Model<ProjectPlan>,
    @InjectModel(Project.name) private readonly projects: Model<Project>,
    @InjectModel(ProjectPlanEvent.name)
    private readonly events: Model<ProjectPlanEvent>,
    private readonly files: FileService
  ) {}

  async listBySlug(slug: string): Promise<Map<string, IPlanTaskAttachment[]>> {
    const docs = await this.attachments
      .find({ slug })
      .sort({ createdAt: 1 })
      .lean();
    const map = new Map<string, IPlanTaskAttachment[]>();
    for (const doc of docs) {
      const list = map.get(doc.taskId) ?? [];
      list.push(toPlanAttachment(doc));
      map.set(doc.taskId, list);
    }
    return map;
  }

  async upload(
    slug: string,
    taskId: string,
    file: Express.Multer.File,
    actor: IPlanActor
  ): Promise<IPlanTaskAttachment> {
    if (!file?.buffer?.length) {
      throw new BadRequestException("No file uploaded");
    }
    if (file.size > PLAN_ATTACHMENT_MAX_BYTES) {
      throw new BadRequestException("The file is too large");
    }
    await this.assertTask(slug, taskId);
    const count = await this.attachments.countDocuments({ slug, taskId });
    if (count >= PLAN_ATTACHMENT_MAX_COUNT) {
      throw new BadRequestException(
        `A task can hold at most ${PLAN_ATTACHMENT_MAX_COUNT} files`
      );
    }
    const id = randomBytes(8).toString("hex");
    const fileName = cleanFileName(file.originalname);
    const contentType = (file.mimetype || "application/octet-stream")
      .toLowerCase()
      .slice(0, 150);
    const key = `${slug}/${taskId}/${id}`;
    const storedKey = await this.files.uploadFile(
      file,
      key,
      S3_FOLDERS.plans,
      undefined,
      true
    );
    if (!storedKey) throw new BadRequestException("No file uploaded");
    try {
      const created = await this.attachments.create({
        id,
        slug,
        taskId,
        fileName,
        contentType,
        size: file.size,
        key: storedKey,
        isImage: SAFE_IMAGE_TYPES.has(contentType),
        createdAt: new Date(),
        createdBy: actor.name,
      });
      await this.log(slug, actor, "attach", taskId, fileName);
      return toPlanAttachment(created);
    } catch (error) {
      await this.files
        .deleteFile(storedKey, S3_FOLDERS.plans)
        .catch((cleanupError) =>
          this.logger.warn(
            `Could not remove an orphan attachment ${storedKey}`,
            cleanupError
          )
        );
      throw error;
    }
  }

  async read(slug: string, taskId: string, id: string) {
    await this.assertTask(slug, taskId);
    const attachment = await this.attachments
      .findOne({ slug, taskId, id })
      .lean();
    if (!attachment) throw this.noAttachment(id);
    const file = await this.files.getFile(
      S3_FOLDERS.plans,
      attachment.key,
      "byteArray"
    );
    return {
      attachment,
      content: Buffer.from(file.content as Uint8Array),
    };
  }

  async remove(slug: string, taskId: string, id: string, actor: IPlanActor) {
    await this.assertTask(slug, taskId);
    const attachment = await this.attachments
      .findOne({ slug, taskId, id })
      .lean();
    if (!attachment) throw this.noAttachment(id);
    await this.files
      .deleteFile(attachment.key, S3_FOLDERS.plans)
      .catch((error) =>
        this.logger.warn(`Could not remove attachment ${attachment.key}`, error)
      );
    await this.attachments.deleteOne({ slug, taskId, id });
    await this.log(slug, actor, "detach", taskId, attachment.fileName);
  }

  async removeForTask(slug: string, taskId: string) {
    const docs = await this.attachments.find({ slug, taskId }).lean();
    await this.removeFiles(docs);
    await this.attachments.deleteMany({ slug, taskId });
  }

  async removeForProject(slug: string) {
    const docs = await this.attachments.find({ slug }).lean();
    await this.removeFiles(docs);
    await this.attachments.deleteMany({ slug });
  }

  private async removeFiles(docs: Pick<ProjectPlanAttachment, "key">[]) {
    if (!docs.length) return;
    try {
      await this.files.deleteFiles(
        docs.map((doc) => doc.key),
        S3_FOLDERS.plans
      );
    } catch (error) {
      this.logger.warn("Could not remove plan attachment files", error);
    }
  }

  private async assertTask(slug: string, taskId: string) {
    const project = await this.projects
      .findOne({ slug })
      .select("blocks")
      .lean();
    if (project && !project.blocks.includes("plan")) {
      throw new NotFoundException("The project has no plan block");
    }
    if (!project) {
      throw new NotFoundException(`There is no project at "${slug}"`);
    }
    const plan = await this.plans.findOne({ slug }).select("tasks").lean();
    if (!plan?.tasks.some((task) => task.id === taskId)) {
      throw this.noTask(taskId);
    }
  }

  private log(
    slug: string,
    actor: IPlanActor,
    action: string,
    taskId: string,
    fileName: string
  ) {
    return this.events.create({
      slug,
      at: new Date(),
      by: actor.name,
      action,
      taskId,
      sectionId: null,
      text: fileName.slice(0, 300),
    });
  }

  private noTask(taskId: string) {
    return new NotFoundException(`There is no task ${taskId} in the plan`);
  }

  private noAttachment(id: string) {
    return new NotFoundException(`There is no attachment ${id}`);
  }
}
