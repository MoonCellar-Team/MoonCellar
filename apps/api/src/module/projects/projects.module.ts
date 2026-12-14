import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { UserModule } from "../user/user.module";
import { Project, ProjectSchema } from "./schemas/project.schema";
import { ProjectData, ProjectDataSchema } from "./schemas/project-data.schema";
import {
  ProjectConnectCode,
  ProjectConnectCodeSchema,
} from "./schemas/project-connect-code.schema";
import {
  ProjectUploadsController,
  ProjectsController,
} from "./projects.controller";
import { ProjectsService } from "./projects.service";
import { ProjectPlansService } from "./project-plans.service";
import { ProjectPlansController } from "./project-plans.controller";
import { PlanAttachmentsService } from "./plan-attachments.service";
import { PlanAttachmentsController } from "./plan-attachments.controller";
import { ProjectActorGuard } from "./project-actor.guard";
import {
  ProjectPlan,
  ProjectPlanAttachment,
  ProjectPlanAttachmentSchema,
  ProjectPlanEvent,
  ProjectPlanEventSchema,
  ProjectPlanSchema,
} from "./schemas/project-plan.schema";

@Module({
  imports: [
    UserModule,
    MongooseModule.forFeature([
      { name: Project.name, schema: ProjectSchema },
      { name: ProjectData.name, schema: ProjectDataSchema },
      { name: ProjectConnectCode.name, schema: ProjectConnectCodeSchema },
      { name: ProjectPlan.name, schema: ProjectPlanSchema },
      { name: ProjectPlanAttachment.name, schema: ProjectPlanAttachmentSchema },
      { name: ProjectPlanEvent.name, schema: ProjectPlanEventSchema },
    ]),
  ],
  controllers: [
    PlanAttachmentsController,
    ProjectPlansController,
    ProjectsController,
    ProjectUploadsController,
  ],
  providers: [
    ProjectsService,
    ProjectPlansService,
    PlanAttachmentsService,
    ProjectActorGuard,
  ],
})
export class ProjectsModule {}
