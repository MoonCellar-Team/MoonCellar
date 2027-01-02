import { FC, useState } from "react";
import classNames from "classnames";
import {
  getCommentTargetFields,
  getUserDisplayName,
  IComment,
  ICommentTarget,
} from "@mooncellar/schemas";
import { RichText } from "@/src/lib/shared/ui/RichText";
import { Spoiler } from "@/src/lib/shared/ui/Spoiler";
import { modal } from "@/src/lib/shared/ui/Modal";
import { ConfirmModal } from "@/src/lib/shared/ui/ConfirmModal";
import { Loader } from "@/src/lib/shared/ui/Loader";
import { Badge } from "@/src/lib/shared/ui/Badge";
import { Button, ButtonColor } from "@/src/lib/shared/ui/Button";
import { ReactionButton } from "@/src/lib/shared/ui/ReactionButton";
import { ScoreValue } from "@/src/lib/shared/ui/ScoreValue";
import { useMinimumLoading } from "@/src/lib/shared/hooks/useMinimumLoading";
import {
  SvgComment,
  SvgFlag,
  SvgHeart,
  SvgReply,
} from "@/src/lib/shared/ui/svg";
import { useAuthStore } from "@/src/lib/shared/store/auth.store";
import { commonUtils } from "@/src/lib/shared/utils/common.utils";
import { toast } from "@/src/lib/shared/utils/toast.utils";
import {
  useCommentLikeMutation,
  useCommentStatusMutation,
  useCreateCommentMutation,
  useDeleteCommentMutation,
  useReportCommentMutation,
  useUpdateCommentMutation,
} from "@/src/lib/entities/comment/api/comment.mutations";
import styles from "@/src/lib/features/comments/ui/CommentThread/CommentThread.module.scss";
import {
  getPlainTextExcerpt,
  useRequireAuth,
} from "@/src/lib/features/comments/model";
import { AuthorName, CommunityAvatar } from "./CommunityAuthor";
import { AuthorStatus } from "@/src/lib/shared/ui/AuthorStatus";
import { CommentComposer } from "./CommentComposer";
import { CommentQuote } from "./CommentQuote";
import { CommentReplies } from "./CommentReplies";

interface ICommentItemProps {
  comment: IComment;
  target: ICommentTarget;
  isReply?: boolean;
}

const REPLY_EXCERPT_LENGTH = 140;

export const CommentItem: FC<ICommentItemProps> = ({
  comment,
  target,
  isReply,
}) => {
  const profile = useAuthStore((state) => state.profile);
  const isAdmin = useAuthStore((state) => state.isAdmin);
  const requireAuth = useRequireAuth();

  const [isRepliesOpen, setIsRepliesOpen] = useState(false);
  const [isReplying, setIsReplying] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  const { mutate: setLike } = useCommentLikeMutation(target);
  const { mutateAsync: createComment } = useCreateCommentMutation(target);
  const { mutateAsync: updateComment } = useUpdateCommentMutation(target);
  const { mutate: deleteComment, isPending: isDeleting } =
    useDeleteCommentMutation(target);
  const { mutate: reportComment } = useReportCommentMutation(target);
  const { mutate: setStatus, isPending: isChangingStatus } =
    useCommentStatusMutation(target);

  const isBusy = useMinimumLoading(isDeleting || isChangingStatus);

  const isOwn = !!profile && profile._id === comment.userId;
  const isVisible = comment.status === "visible";
  const isReadable = !!comment.body;
  const isReplyToReply =
    !!comment.replyToId && comment.replyToId !== comment.parentId;
  const authorName = getUserDisplayName(comment.author, "a player");

  const toggleLike = () =>
    requireAuth((viewer) => {
      if (viewer._id === comment.userId) {
        toast.error({
          title: "Not available",
          description: "You can't like your own comment",
        });
        return;
      }

      setLike({ commentId: comment._id, isLiked: !comment.isLiked });
    });

  const confirmDelete = () => {
    const modalId = `delete-comment-${comment._id}`;

    modal.open(
      <ConfirmModal
        title="Delete comment"
        message="Delete this comment? Replies to it stay visible."
        onConfirm={() => {
          modal.close(modalId);
          deleteComment(comment._id);
        }}
        onCancel={() => modal.close(modalId)}
      />,
      { id: modalId }
    );
  };

  const replyComposer = isReplying && (
    <CommentComposer
      submitLabel="Reply"
      pendingLabel="Sending…"
      placeholder="Write a reply…"
      context={
        <CommentQuote
          label={
            <>
              Replying to <b>{authorName}</b>
            </>
          }
          text={getPlainTextExcerpt(comment.body, REPLY_EXCERPT_LENGTH)}
        />
      }
      onCancel={() => setIsReplying(false)}
      onSubmit={(body, isSpoiler) =>
        createComment({
          ...getCommentTargetFields(target),
          parentId: comment._id,
          body,
          isSpoiler,
        }).then(() => {
          setIsReplying(false);
          setIsRepliesOpen(true);
        })
      }
    />
  );

  return (
    <article
      className={classNames(isReply ? styles.reply : styles.entry, {
        [styles.busy]: isBusy,
      })}
      aria-busy={isBusy}
    >
      {isBusy && <Loader type="pulse" className={styles.busy__loader} />}
      <CommunityAvatar
        author={isReadable ? comment.author : null}
        isSmall={isReply}
      />
      <div className={styles.entry__main}>
        {!isReadable ? (
          <p className={styles.removed}>
            {comment.status === "deleted"
              ? "This comment was deleted."
              : "This comment was hidden by a moderator."}
          </p>
        ) : (
          <>
            <div className={styles.entry__head}>
              <AuthorName author={comment.author} />
              {!!comment.authorPlaythrough && (
                <AuthorStatus
                  category={comment.authorPlaythrough.category}
                  time={comment.authorPlaythrough.time}
                  isMastered={comment.authorPlaythrough.isMastered}
                />
              )}
              {isReplyToReply && (
                <span className={styles.replyTo}>
                  <SvgReply size="12" style={{ color: "inherit" }} />
                  to{" "}
                  <b>
                    {getUserDisplayName(
                      comment.replyTo?.author,
                      "a removed comment"
                    )}
                  </b>
                </span>
              )}
              <time
                dateTime={comment.createdAt}
                className={styles.entry__meta}
                suppressHydrationWarning
              >
                {commonUtils.getHumanDate(comment.createdAt)}
              </time>
              {comment.status === "hidden" && (
                <Badge tone="attention">Hidden</Badge>
              )}
              {isAdmin && !!comment.reportsCount && (
                <Badge tone="attention">
                  {comment.reportsCount}{" "}
                  {comment.reportsCount === 1 ? "report" : "reports"}
                </Badge>
              )}
            </div>
            {!!comment.reviewId && (
              <CommentQuote
                label={
                  comment.review ? (
                    <>
                      On{" "}
                      <b>
                        {getUserDisplayName(comment.review.author, "a player")}
                      </b>
                      &apos;s review ·{" "}
                      {commonUtils.upFL(comment.review.category)}
                      {comment.review.rating !== null && (
                        <>
                          {" · "}
                          <ScoreValue
                            value={comment.review.rating}
                            size="inline"
                          />
                        </>
                      )}
                    </>
                  ) : (
                    "On a review that is no longer public"
                  )
                }
                text={comment.review?.excerpt}
              />
            )}
            {isEditing ? (
              <CommentComposer
                submitLabel="Save"
                pendingLabel="Saving…"
                placeholder="Edit your comment…"
                initialBody={comment.body}
                initialSpoiler={comment.isSpoiler}
                onCancel={() => setIsEditing(false)}
                onSubmit={(body, isSpoiler) =>
                  updateComment({
                    commentId: comment._id,
                    data: { body, isSpoiler },
                  }).then(() => setIsEditing(false))
                }
              />
            ) : (
              <Spoiler isActive={comment.isSpoiler}>
                <RichText content={comment.body} />
              </Spoiler>
            )}
            <div className={styles.entry__actions}>
              {isVisible && (
                <ReactionButton
                  icon={<SvgHeart size="16" style={{ color: "inherit" }} />}
                  count={comment.likesCount}
                  isActive={comment.isLiked}
                  ariaLabel="Like"
                  onClick={toggleLike}
                />
              )}
              {isVisible && (
                <Button
                  type="button"
                  color={ButtonColor.GHOST}
                  onClick={() => requireAuth(() => setIsReplying(true))}
                >
                  <SvgReply size="16" style={{ color: "inherit" }} />
                  Reply
                </Button>
              )}
              {isOwn && isVisible && !isEditing && (
                <Button
                  type="button"
                  color={ButtonColor.GHOST}
                  onClick={() => setIsEditing(true)}
                >
                  Edit
                </Button>
              )}
              {(isOwn || isAdmin) && (
                <Button
                  type="button"
                  color={ButtonColor.GHOST}
                  onClick={confirmDelete}
                >
                  Delete
                </Button>
              )}
              {!!profile &&
                !isOwn &&
                isVisible &&
                (comment.isReported ? (
                  <span className={styles.entry__meta}>Reported</span>
                ) : (
                  <Button
                    type="button"
                    color={ButtonColor.GHOST}
                    onClick={() => reportComment(comment._id)}
                  >
                    <SvgFlag size="16" style={{ color: "inherit" }} />
                    Report
                  </Button>
                ))}
              {isAdmin && (
                <Button
                  type="button"
                  color={ButtonColor.GHOST}
                  onClick={() =>
                    setStatus({
                      commentId: comment._id,
                      status: isVisible ? "hidden" : "visible",
                    })
                  }
                >
                  {isVisible ? "Hide" : "Restore"}
                </Button>
              )}
            </div>
          </>
        )}
        {isReply && replyComposer}
        {!isReply &&
          (!!comment.repliesCount || isReplying || isRepliesOpen) && (
            <div className={styles.thread}>
              {replyComposer}
              {isRepliesOpen ? (
                <CommentReplies commentId={comment._id} target={target} />
              ) : (
                !!comment.repliesCount && (
                  <Button
                    type="button"
                    color={ButtonColor.GHOST}
                    isAccentText
                    className={styles.threadAction}
                    onClick={() => setIsRepliesOpen(true)}
                  >
                    <SvgComment size="16" style={{ color: "inherit" }} />
                    {`${comment.repliesCount} ${comment.repliesCount === 1 ? "reply" : "replies"}`}
                  </Button>
                )
              )}
            </div>
          )}
      </div>
    </article>
  );
};
