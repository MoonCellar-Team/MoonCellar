import { BadRequestException, NotFoundException } from "@nestjs/common";
import { S3_FOLDERS } from "../../shared/s3";
import {
  PlanAttachmentsService,
  toPlanAttachment,
} from "./plan-attachments.service";

const CREATED = new Date("2026-10-23T10:00:00Z");

const chain = <T>(value: T) => {
  const query = {
    select: jest.fn(() => query),
    sort: jest.fn(() => query),
    lean: jest.fn().mockResolvedValue(value),
  };
  return query;
};

const attachmentDoc = (extra: Record<string, unknown> = {}) => ({
  id: "abc123",
  slug: "mooncellar",
  taskId: "H1",
  fileName: "notes.md",
  contentType: "text/markdown",
  size: 12,
  key: "mooncellar/H1/abc123",
  isImage: false,
  createdAt: CREATED,
  createdBy: "alice",
  ...extra,
});

const createService = (
  options: {
    project?: Record<string, unknown> | null;
    plan?: Record<string, unknown> | null;
    attachment?: Record<string, unknown> | null;
    docs?: Record<string, unknown>[];
    count?: number;
  } = {}
) => {
  const project =
    options.project === undefined ? { blocks: ["plan"] } : options.project;
  const plan =
    options.plan === undefined ? { tasks: [{ id: "H1" }] } : options.plan;
  const attachment =
    options.attachment === undefined ? attachmentDoc() : options.attachment;
  const attachments = {
    find: jest.fn(() => chain(options.docs ?? [])),
    findOne: jest.fn(() => chain(attachment)),
    countDocuments: jest.fn().mockResolvedValue(options.count ?? 0),
    create: jest.fn(async (doc: Record<string, unknown>) => ({
      ...doc,
      createdAt: CREATED,
    })),
    deleteOne: jest.fn().mockResolvedValue({ deletedCount: 1 }),
    deleteMany: jest.fn().mockResolvedValue({ deletedCount: 1 }),
  };
  const plans = { findOne: jest.fn(() => chain(plan)) };
  const projects = { findOne: jest.fn(() => chain(project)) };
  const events = { create: jest.fn().mockResolvedValue({}) };
  const files = {
    uploadFile: jest.fn().mockResolvedValue("mooncellar/H1/abc123"),
    getFile: jest.fn().mockResolvedValue({
      content: new Uint8Array([1, 2, 3]),
    }),
    deleteFile: jest.fn().mockResolvedValue(undefined),
    deleteFiles: jest.fn().mockResolvedValue(undefined),
  };
  const service = new PlanAttachmentsService(
    attachments as never,
    plans as never,
    projects as never,
    events as never,
    files as never
  );
  return { service, attachments, plans, projects, events, files };
};

const file = (extra: Record<string, unknown> = {}): Express.Multer.File =>
  ({
    originalname: "C:\\docs\\notes.md",
    mimetype: "TEXT/Markdown",
    size: 12,
    buffer: Buffer.from("hello world!"),
    ...extra,
  }) as Express.Multer.File;

const actor = { name: "alice" } as never;

describe("toPlanAttachment", () => {
  it("maps the stored fields to the API shape", () => {
    expect(toPlanAttachment(attachmentDoc() as never)).toEqual({
      id: "abc123",
      fileName: "notes.md",
      contentType: "text/markdown",
      size: 12,
      isImage: false,
      createdAt: CREATED.toISOString(),
    });
  });
});

describe("PlanAttachmentsService.upload", () => {
  it("stores a private file and logs the attachment", async () => {
    const { service, attachments, files, events } = createService();

    const result = await service.upload("mooncellar", "H1", file(), actor);

    expect(files.uploadFile).toHaveBeenCalledWith(
      expect.any(Object),
      expect.stringMatching(/^mooncellar\/H1\/[a-f0-9]{16}$/),
      S3_FOLDERS.plans,
      undefined,
      true
    );
    expect(attachments.create).toHaveBeenCalledWith(
      expect.objectContaining({
        fileName: "notes.md",
        contentType: "text/markdown",
        createdBy: "alice",
        isImage: false,
      })
    );
    expect(events.create).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "attach",
        taskId: "H1",
        text: "notes.md",
      })
    );
    expect(result.fileName).toBe("notes.md");
  });

  it("marks safe images and keeps an unsafe type as a download", async () => {
    const { service } = createService();

    const png = await service.upload(
      "mooncellar",
      "H1",
      file({ mimetype: "IMAGE/PNG" }),
      actor
    );
    const html = await service.upload(
      "mooncellar",
      "H1",
      file({ mimetype: "text/html" }),
      actor
    );

    expect(png.isImage).toBe(true);
    expect(html.isImage).toBe(false);
  });

  it("cleans the stored file when saving the attachment fails", async () => {
    const { service, attachments, files } = createService();
    attachments.create.mockRejectedValueOnce(new Error("database down"));

    await expect(
      service.upload("mooncellar", "H1", file(), actor)
    ).rejects.toThrow("database down");
    expect(files.deleteFile).toHaveBeenCalledWith(
      "mooncellar/H1/abc123",
      S3_FOLDERS.plans
    );
  });

  it("refuses an empty upload, a large file, too many files and a missing task", async () => {
    const { service } = createService();

    await expect(
      service.upload(
        "mooncellar",
        "H1",
        file({ buffer: Buffer.alloc(0) }),
        actor
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.upload(
        "mooncellar",
        "H1",
        file({ size: 8 * 1024 * 1024 + 1 }),
        actor
      )
    ).rejects.toBeInstanceOf(BadRequestException);

    const full = createService({ count: 50 });
    await expect(
      full.service.upload("mooncellar", "H1", file(), actor)
    ).rejects.toBeInstanceOf(BadRequestException);

    const missing = createService({ plan: { tasks: [] } });
    await expect(
      missing.service.upload("mooncellar", "H1", file(), actor)
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("refuses a project without the plan block", async () => {
    const { service } = createService({ project: { blocks: ["decomp"] } });

    await expect(
      service.upload("mooncellar", "H1", file(), actor)
    ).rejects.toThrow("no plan block");
  });
});

describe("PlanAttachmentsService.remove", () => {
  it("removes the file and its record", async () => {
    const { service, files, attachments, events } = createService();

    await service.remove("mooncellar", "H1", "abc123", actor);

    expect(files.deleteFile).toHaveBeenCalledWith(
      "mooncellar/H1/abc123",
      S3_FOLDERS.plans
    );
    expect(attachments.deleteOne).toHaveBeenCalledWith({
      slug: "mooncellar",
      taskId: "H1",
      id: "abc123",
    });
    expect(events.create).toHaveBeenCalledWith(
      expect.objectContaining({ action: "detach" })
    );
  });

  it("removes files for a task and for a project", async () => {
    const docs = [
      attachmentDoc({ id: "a", key: "k1" }),
      attachmentDoc({ id: "b", key: "k2" }),
    ];
    const { service, files, attachments } = createService({ docs });

    await service.removeForTask("mooncellar", "H1");
    expect(files.deleteFiles).toHaveBeenCalledWith(
      ["k1", "k2"],
      S3_FOLDERS.plans
    );
    expect(attachments.deleteMany).toHaveBeenCalledWith({
      slug: "mooncellar",
      taskId: "H1",
    });

    await service.removeForProject("mooncellar");
    expect(attachments.deleteMany).toHaveBeenCalledWith({
      slug: "mooncellar",
    });
  });
});
