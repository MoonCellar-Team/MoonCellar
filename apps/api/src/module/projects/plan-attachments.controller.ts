import {
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import type { Response } from "express";
import { PLAN_ATTACHMENT_MAX_BYTES } from "@mooncellar/schemas";
import { PlanBlockDto } from "../../shared/zod/dto/projects.dto";
import {
  ProjectActorGuard,
  type IProjectActorRequest,
} from "./project-actor.guard";
import type { IPlanActor } from "./project-plans.service";
import { ProjectPlansService } from "./project-plans.service";
import { PlanAttachmentsService } from "./plan-attachments.service";

const actorOf = (request: IProjectActorRequest): IPlanActor =>
  request.projectActor as IPlanActor;

const contentDisposition = (
  fileName: string,
  disposition: "inline" | "attachment"
) => {
  const fallback =
    fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_") || "file";
  return `${disposition}; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
};

@ApiTags("Project plans")
@Controller("projects/:slug/plan/tasks/:taskId/attachments")
@ApiCookieAuth()
@ApiBearerAuth()
@UseGuards(ProjectActorGuard)
export class PlanAttachmentsController {
  constructor(
    private readonly attachments: PlanAttachmentsService,
    private readonly plans: ProjectPlansService
  ) {}

  @Post()
  @ApiOperation({ summary: "Attach a file to a plan task" })
  @ApiConsumes("multipart/form-data")
  @ApiOkResponse({ type: PlanBlockDto })
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: PLAN_ATTACHMENT_MAX_BYTES, files: 1 },
    })
  )
  async upload(
    @Param("slug") slug: string,
    @Param("taskId") taskId: string,
    @UploadedFile() file: Express.Multer.File,
    @Req() request: IProjectActorRequest
  ) {
    await this.attachments.upload(slug, taskId, file, actorOf(request));
    return this.plans.getPlan(slug);
  }

  @Get(":attachmentId/content")
  @ApiOperation({ summary: "Download or preview a plan attachment" })
  async content(
    @Param("slug") slug: string,
    @Param("taskId") taskId: string,
    @Param("attachmentId") attachmentId: string,
    @Query("download") download: string | undefined,
    @Res({ passthrough: true }) response: Response
  ) {
    const { attachment, content } = await this.attachments.read(
      slug,
      taskId,
      attachmentId
    );
    const forceDownload = download === "1" || !attachment.isImage;
    const type = attachment.isImage
      ? attachment.contentType
      : "application/octet-stream";
    response.setHeader("Content-Type", type);
    response.setHeader("Content-Length", String(content.length));
    response.setHeader(
      "Content-Disposition",
      contentDisposition(
        attachment.fileName,
        forceDownload ? "attachment" : "inline"
      )
    );
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; sandbox"
    );
    return new StreamableFile(content);
  }

  @Delete(":attachmentId")
  @ApiOperation({ summary: "Remove a file from a plan task" })
  @ApiOkResponse({ type: PlanBlockDto })
  async remove(
    @Param("slug") slug: string,
    @Param("taskId") taskId: string,
    @Param("attachmentId") attachmentId: string,
    @Req() request: IProjectActorRequest
  ) {
    await this.attachments.remove(slug, taskId, attachmentId, actorOf(request));
    return this.plans.getPlan(slug);
  }
}
