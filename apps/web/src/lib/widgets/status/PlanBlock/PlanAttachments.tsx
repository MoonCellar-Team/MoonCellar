import { FC, useEffect, useState } from "react";
import {
  IPlanTaskAttachment,
  PLAN_ATTACHMENT_MAX_BYTES,
  PLAN_ATTACHMENT_MAX_COUNT,
} from "@mooncellar/schemas";
import {
  useDeletePlanAttachmentMutation,
  useUploadPlanAttachmentMutation,
} from "@/src/lib/entities/project/api";
import { projectsApi } from "@/src/lib/shared/api";
import { Button, ButtonColor } from "@/src/lib/shared/ui/Button";
import { UploadButton } from "@/src/lib/shared/ui/Fields";
import { toast } from "@/src/lib/shared/utils/toast.utils";
import styles from "./PlanBlock.module.scss";

const formatSize = (size: number) => {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

interface IAttachmentPreviewProps {
  slug: string;
  taskId: string;
  attachment: IPlanTaskAttachment;
}

const AttachmentPreview: FC<IAttachmentPreviewProps> = ({
  slug,
  taskId,
  attachment,
}) => {
  const [src, setSrc] = useState<string>();

  useEffect(() => {
    let isActive = true;
    let objectUrl: string | undefined;

    projectsApi
      .getPlanAttachment(slug, taskId, attachment.id)
      .then(({ data }) => {
        if (!isActive) return;
        objectUrl = URL.createObjectURL(data);
        setSrc(objectUrl);
      })
      .catch(() => undefined);

    return () => {
      isActive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [slug, taskId, attachment.id]);

  if (!src) {
    return <span className={styles.attachment__placeholder}>Loading...</span>;
  }

  return (
    <button
      type="button"
      className={styles.attachment__preview}
      aria-label={`Open ${attachment.fileName}`}
      onClick={() => window.open(src, "_blank", "noopener,noreferrer")}
    >
      <img src={src} alt={attachment.fileName} />
    </button>
  );
};

interface IPlanAttachmentsProps {
  slug: string;
  taskId: string;
  attachments: IPlanTaskAttachment[];
}

export const PlanAttachments: FC<IPlanAttachmentsProps> = ({
  slug,
  taskId,
  attachments,
}) => {
  const upload = useUploadPlanAttachmentMutation(slug, taskId);
  const remove = useDeletePlanAttachmentMutation(slug, taskId);
  const isPending = upload.isPending || remove.isPending;

  const handleUpload = (file: File) => {
    if (file.size > PLAN_ATTACHMENT_MAX_BYTES) {
      toast.error({
        title: "File is too large",
        description: "Attachments can be up to 8 MB.",
      });
      return;
    }

    if (attachments.length >= PLAN_ATTACHMENT_MAX_COUNT) {
      toast.error({
        title: "Too many attachments",
        description: `A task can have up to ${PLAN_ATTACHMENT_MAX_COUNT} files.`,
      });
      return;
    }

    upload.mutate(file);
  };

  const download = async (attachment: IPlanTaskAttachment) => {
    try {
      const { data } = await projectsApi.getPlanAttachment(
        slug,
        taskId,
        attachment.id,
        true
      );
      const objectUrl = URL.createObjectURL(data);
      const link = document.createElement("a");

      link.href = objectUrl;
      link.download = attachment.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
    } catch {
      void 0;
    }
  };

  return (
    <div className={styles.attachments}>
      <div className={styles.attachments__upload}>
        <UploadButton
          label="Attach file"
          accept="*/*"
          tooltip="Up to 8 MB"
          disabled={isPending}
          fileName={null}
          onFile={handleUpload}
        />
        <span className={styles.hint}>
          {attachments.length}/{PLAN_ATTACHMENT_MAX_COUNT}
        </span>
      </div>
      {!!attachments.length && (
        <ul className={styles.attachments__list}>
          {attachments.map((attachment) => (
            <li key={attachment.id} className={styles.attachment}>
              {attachment.isImage ? (
                <AttachmentPreview
                  slug={slug}
                  taskId={taskId}
                  attachment={attachment}
                />
              ) : (
                <span className={styles.attachment__file}>File</span>
              )}
              <span className={styles.attachment__meta}>
                <button
                  type="button"
                  className={styles.attachment__name}
                  onClick={() => download(attachment)}
                >
                  {attachment.fileName}
                </button>
                <span className={styles.attachment__size}>
                  {formatSize(attachment.size)}
                </span>
              </span>
              <Button
                color={ButtonColor.RED}
                disabled={isPending}
                onClick={() => remove.mutate(attachment.id)}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
