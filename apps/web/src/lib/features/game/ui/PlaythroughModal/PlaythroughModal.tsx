import { Field, TextField } from "@/src/lib/shared/ui/Fields";
import { FC, useCallback, useEffect, useRef, useState } from "react";
import styles from "./PlaythroughModal.module.scss";
import { Dropdown } from "@/src/lib/shared/ui/Dropdown";
import { ButtonGroup } from "@/src/lib/shared/ui/Button/ButtonGroup";
import { Button, ButtonColor } from "@/src/lib/shared/ui/Button";
import { Tabs } from "@/src/lib/shared/ui/Tabs";
import { Scrollbar } from "@/src/lib/shared/ui/Scrollbar";
import { IRichEditorHandle, RichEditor } from "@/src/lib/shared/ui/RichEditor";
import { DatePicker } from "@/src/lib/shared/ui/DatePicker";
import { ToggleSwitch } from "@/src/lib/shared/ui/ToggleSwitch";
import { commonUtils } from "@/src/lib/shared/utils/common.utils";
import { useAuthStore } from "@/src/lib/shared/store/auth.store";
import { useUserStore } from "@/src/lib/shared/store/user.store";
import {
  IPlaythrough,
  IPlaythroughMinimal,
  ISavePlaythroughRequest,
  ISavePlaythroughRequestInput,
  SavePlaythroughRequestSchema,
  IGameResponse,
} from "@mooncellar/schemas";
import { Controller, DefaultValues, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader } from "@/src/lib/shared/ui/Loader";
import {
  MIN_LOADER_DURATION,
  useMinimumLoading,
} from "@/src/lib/shared/hooks/useMinimumLoading";
import { Errors } from "@/src/lib/shared/ui/Errors";
import { SvgPlus } from "@/src/lib/shared/ui/svg";
import { modal } from "@/src/lib/shared/ui/Modal";
import classNames from "classnames";
import { Box } from "@/src/lib/shared/ui/Box";
import { toast } from "@/src/lib/shared/utils/toast.utils";
import { useCommonStore } from "@/src/lib/shared/store/common.store";
import { usePlaythroughsQuery } from "@/src/lib/entities/playthrough/api/playthrough.queries";
import {
  useCreatePlaythroughMutation,
  useUpdatePlaythroughMutation,
  useDeletePlaythroughMutation,
} from "@/src/lib/entities/playthrough/api/playthrough.mutations";

export interface IPlaythroughInitialDraft {
  category?: IPlaythroughMinimal["category"];
  date?: string;
  time?: number;
  platformId?: string;
  platform?: string;
}

interface IPlaythroughModalProps {
  userId: string;
  game: IGameResponse;
  isReview?: boolean;
  initialDraft?: IPlaythroughInitialDraft;
}

export const PLAYTHROUGH_MODAL_ID = "game-playthroughs";

const playthroughCategories: IPlaythroughMinimal["category"][] = [
  "wishlist",
  "playing",
  "completed",
  "played",
  "backlog",
  "dropped",
];

const PLAYTHROUGH_TABS_SCROLL_ID = "playthrough-tabs";

const categoriesWithDate: IPlaythroughMinimal["category"][] = ["completed"];

const categoriesWithoutComment: IPlaythroughMinimal["category"][] = [
  "wishlist",
  "playing",
];

const MODAL_APPEARANCE_DURATION = 300;

const getReviewablePlaythrough = <T extends IPlaythroughMinimal>(
  playthroughs: T[]
) =>
  [...playthroughs]
    .reverse()
    .find((play) => !categoriesWithoutComment.includes(play.category));

const reusableDraftCategories: ReadonlySet<IPlaythroughMinimal["category"]> =
  new Set(["playing", "dropped", "wishlist", "backlog"]);

const getDraftTargetPlaythrough = <T extends IPlaythroughMinimal>(
  playthroughs: T[]
) => {
  const reversed = [...playthroughs].reverse();
  return (
    reversed.find((play) => play.category === "playing") ??
    reversed.find((play) => reusableDraftCategories.has(play.category))
  );
};

const PLATFORM_HINT_MATCHERS: Record<string, string[]> = {
  pc: ["pc (microsoft windows)", "windows", "pc", "linux"],
  linux: ["linux", "pc (microsoft windows)", "pc"],
  ps2: ["playstation 2", "ps2"],
  ps3: ["playstation 3", "ps3"],
  ps1: ["playstation", "ps1", "psx"],
  psp: ["playstation portable", "psp"],
  switch: ["nintendo switch", "switch"],
  wii: ["wii", "nintendo wii"],
  gamecube: ["nintendo gamecube", "gamecube"],
  dolphin: ["wii", "nintendo gamecube", "gamecube"],
  gba: ["game boy advance", "gba"],
  gbc: ["game boy color", "gbc"],
  gb: ["game boy"],
  nds: ["nintendo ds", "nds"],
  "3ds": ["nintendo 3ds", "3ds"],
  snes: ["super nintendo", "snes", "super famicom"],
  nes: ["nintendo entertainment system", "nes", "famicom"],
  n64: ["nintendo 64", "n64"],
  megadrive: ["sega mega drive", "genesis"],
};

const resolvePlatformIdFromDraft = (
  draft: IPlaythroughInitialDraft,
  gamePlatformIds: string[] | undefined,
  systems:
    | { _id: string; name: string; abbreviation?: string; slug?: string }[]
    | undefined
): string | undefined => {
  const availableIds = gamePlatformIds ?? [];
  if (draft.platformId) {
    if (availableIds.length === 0 || availableIds.includes(draft.platformId)) {
      return draft.platformId;
    }
  }
  const hint = draft.platform?.trim().toLowerCase();
  if (hint && systems?.length) {
    const gameSystems =
      availableIds.length > 0
        ? systems.filter((sys) => availableIds.includes(sys._id))
        : systems;
    const byId = gameSystems.find((sys) => sys._id.toLowerCase() === hint);
    if (byId) return byId._id;
    const byExactName = gameSystems.find(
      (sys) =>
        sys.name.trim().toLowerCase() === hint ||
        sys.abbreviation?.trim().toLowerCase() === hint ||
        sys.slug?.trim().toLowerCase() === hint
    );
    if (byExactName) return byExactName._id;
    const aliases = PLATFORM_HINT_MATCHERS[hint] ?? [hint];
    for (const alias of aliases) {
      const found = gameSystems.find(
        (sys) =>
          sys.name.toLowerCase().includes(alias) ||
          sys.abbreviation?.toLowerCase() === alias ||
          sys.slug?.toLowerCase() === alias
      );
      if (found) return found._id;
    }
  }
  if (availableIds.length === 1) {
    return availableIds[0];
  }
  return undefined;
};

export const PlaythroughModal: FC<IPlaythroughModalProps> = ({
  game,
  userId,
  isReview,
  initialDraft,
}) => {
  const { profile } = useAuthStore();
  const { systems } = useCommonStore();
  const knownPlaythroughs = useUserStore(
    (state) => state.parsedPlaythroughs?.[game._id]
  );

  const [playthroughId, setPlaythroughId] = useState<string>();
  const [isFlushing, setIsFlushing] = useState(false);
  const editorRef = useRef<IRichEditorHandle>(null);
  const didApplyDraftPlatformRef = useRef(false);
  const draftTargetIdRef = useRef<string | undefined>(undefined);

  const {
    register,
    control,
    setValue,
    reset,
    watch,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm<ISavePlaythroughRequestInput, unknown, ISavePlaythroughRequest>({
    mode: "all",
    resolver: zodResolver(SavePlaythroughRequestSchema),
  });

  const { data: playthroughs = [], isPending } = usePlaythroughsQuery(
    userId,
    game._id
  );
  const { mutate: createPlaythrough, isPending: isCreating } =
    useCreatePlaythroughMutation();
  const { mutate: updatePlaythrough, isPending: isUpdating } =
    useUpdatePlaythroughMutation();
  const { mutate: deletePlaythrough, isPending: isDeleting } =
    useDeletePlaythroughMutation();

  const getFormValues = useCallback(
    (
      playthrough?: IPlaythrough,
      isPublishing?: boolean
    ): DefaultValues<ISavePlaythroughRequestInput> => ({
      userId,
      gameId: game._id,
      category:
        playthrough?.category || (isPublishing ? undefined : "wishlist"),
      platformId: playthrough?.platformId,
      date: playthrough?.date || undefined,
      time: playthrough?.time,
      comment: playthrough?.comment || "",
      isMastered: playthrough?.isMastered || false,
      isPublic: !!isPublishing || !!playthrough?.isPublic,
      isSpoiler: !!playthrough?.isSpoiler,
    }),
    [game._id, userId]
  );

  const addHandler = useCallback(
    (isPublishing?: boolean) => {
      setPlaythroughId(undefined);

      reset(getFormValues(undefined, isPublishing));
    },
    [getFormValues, reset]
  );

  const selectHandler = useCallback(
    (playthrough: IPlaythrough, isPublishing?: boolean) => {
      setPlaythroughId(playthrough._id);

      reset(getFormValues(playthrough, isPublishing));
    },
    [getFormValues, reset]
  );

  const saveHandler = async (data: ISavePlaythroughRequest) => {
    if (!profile) return;

    let payload = data;

    if (editorRef.current) {
      setIsFlushing(true);

      try {
        payload = { ...data, comment: await editorRef.current.flushUploads() };
      } catch {
        toast.error({
          title: "Upload failed",
          description: "The images could not be uploaded, nothing was saved.",
        });
        return;
      } finally {
        setIsFlushing(false);
      }
    }

    if (playthroughId) {
      updatePlaythrough(
        { userId: profile._id, playthroughId, playthrough: payload },
        {
          onSuccess: (playthrough) => {
            selectHandler(playthrough);
            toast.success({ description: "Playthrough successfully updated" });
          },
        }
      );
      return;
    }
    createPlaythrough(payload, {
      onSuccess: (playthrough) => {
        selectHandler(playthrough);
        toast.success({ description: "Playthrough successfully created" });
      },
    });
  };

  const categoryHandler = (index: number) => {
    const category = playthroughCategories[index];

    setValue("category", category, { shouldValidate: true });

    if (categoriesWithDate.includes(category) && !watch("date")) {
      setValue("date", commonUtils.formatDate(new Date(), { isISO: true }), {
        shouldValidate: true,
      });
    }
  };

  const deleteHandler = () => {
    if (!profile || !playthroughId) return;

    deletePlaythrough(
      { userId: profile._id, playthroughId },
      {
        onSuccess: () => {
          setPlaythroughId(undefined);
          reset(getFormValues());
          toast.success({ description: "Playthrough successfully removed" });
        },
      }
    );
  };

  useEffect(() => {
    if (isPending) return;

    if (initialDraft) {
      const target = getDraftTargetPlaythrough(playthroughs);
      draftTargetIdRef.current = target?._id;
      setPlaythroughId(target?._id);
      const resolvedPlatformId =
        target?.platformId ??
        resolvePlatformIdFromDraft(initialDraft, game.platformIds, systems);
      if (resolvedPlatformId) {
        didApplyDraftPlatformRef.current = true;
      }
      reset({
        ...getFormValues(target),
        category: initialDraft.category ?? target?.category ?? "wishlist",
        date: initialDraft.date ?? target?.date ?? undefined,
        time: initialDraft.time ?? target?.time,
        platformId: resolvedPlatformId,
      });
      return;
    }

    if (isReview) {
      const reviewable = getReviewablePlaythrough(playthroughs);

      reviewable ? selectHandler(reviewable, true) : addHandler(true);
      return;
    }

    const last = playthroughs.at(-1);
    last ? selectHandler(last) : addHandler();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, game._id, isPending]);

  useEffect(() => {
    if (
      isPending ||
      !initialDraft ||
      didApplyDraftPlatformRef.current ||
      playthroughId !== draftTargetIdRef.current ||
      !systems?.length
    ) {
      return;
    }
    const resolvedPlatformId = resolvePlatformIdFromDraft(
      initialDraft,
      game.platformIds,
      systems
    );
    if (resolvedPlatformId) {
      didApplyDraftPlatformRef.current = true;
      setValue("platformId", resolvedPlatformId, { shouldValidate: true });
    }
  }, [isPending, initialDraft, playthroughId, game.platformIds, systems, setValue]);

  const isOpening = useMinimumLoading(
    isPending,
    MODAL_APPEARANCE_DURATION + MIN_LOADER_DURATION
  );
  const isSaving = useMinimumLoading(isCreating || isUpdating || isDeleting);
  const isLoading = isOpening || isSaving;
  const listedPlaythroughs: IPlaythroughMinimal[] = isPending
    ? (knownPlaythroughs ?? [])
    : playthroughs;
  const expectedPlaythrough = initialDraft
    ? getDraftTargetPlaythrough(listedPlaythroughs)
    : isReview
      ? getReviewablePlaythrough(listedPlaythroughs)
      : listedPlaythroughs.at(-1);
  const category =
    watch("category") ?? initialDraft?.category ?? expectedPlaythrough?.category;
  const isWithoutComment =
    !category || categoriesWithoutComment.includes(category);

  const isCompleted = watch("category") === "completed";

  useEffect(() => {
    if (playthroughId) return;

    const tabs = document.getElementById(PLAYTHROUGH_TABS_SCROLL_ID);

    tabs?.scrollTo({ left: tabs.scrollWidth, behavior: "smooth" });
  }, [playthroughId, listedPlaythroughs.length]);

  const masteredButton = (
    <Button
      type="button"
      color={ButtonColor.SEGMENTED}
      active={!!watch("isMastered")}
      aria-pressed={!!watch("isMastered")}
      className={styles.modal__mastered}
      onClick={() => setValue("isMastered", !watch("isMastered"))}
    >
      {watch("isMastered") ? "★" : "☆"} Mastered
    </Button>
  );

  return (
    <Box
      title="Playthroughs"
      isTitleStart
      onClose={() => modal.close(PLAYTHROUGH_MODAL_ID)}
      isWithScrollBar
      headStyle={{ padding: "var(--padding-x4) var(--padding-x5)" }}
      contentStyle={{ padding: "var(--padding-x5)" }}
      classNameContent={styles.wrapper}
    >
      <div
        className={classNames(styles.modal, {
          [styles.modal_compact]: isWithoutComment,
        })}
      >
        {!!listedPlaythroughs.length && (
          <div className={styles.modal__top}>
            <Scrollbar
              id={PLAYTHROUGH_TABS_SCROLL_ID}
              isHorizontal
              type="absolute"
              classNameContainer={styles.modal__tabsScroll}
              contentStyle={{ paddingInline: 0 }}
            >
              <Tabs
                isFit
                defaultTabIndex={
                  playthroughId
                    ? listedPlaythroughs.findIndex(
                        (play) => play._id === playthroughId
                      )
                    : listedPlaythroughs.length
                }
                isUseDefaultIndex
                isStopPropagation
                contents={[
                  ...listedPlaythroughs.map((play) => ({
                    tabName: commonUtils.upFL(play?.category),
                    onTabClick: () => {
                      const playthrough = playthroughs.find(
                        (item) => item._id === play._id
                      );

                      if (playthrough) selectHandler(playthrough);
                    },
                  })),
                  {
                    tabName: "New",
                    isHidden: isPending || !!playthroughId,
                  },
                ]}
              />
            </Scrollbar>
            <ButtonGroup
              buttons={[
                {
                  title: <SvgPlus />,
                  onClick: () => addHandler(),
                  color: ButtonColor.ACCENT,
                  hidden: !playthroughId,
                  compact: true,
                },
              ]}
            />
          </div>
        )}
        {isLoading && <Loader type="pacman" />}
        <form
          className={classNames(styles.modal__bottom, {
            [styles.modal__bottom_active]: !isLoading,
          })}
          onSubmit={handleSubmit(saveHandler)}
        >
          <Errors
            errors={
              !!errors
                ? Object.keys(errors).map((key) => ({
                    title: commonUtils.upFL(key),
                    description:
                      errors[key as keyof ISavePlaythroughRequest]?.message,
                  }))
                : []
            }
          />
          <Field label="Category">
            <div className={styles.modal__categoryTabs}>
              <Scrollbar isHorizontal contentStyle={{ paddingInline: 0 }}>
                <Tabs
                  theme="segmented"
                  ariaLabel="Category"
                  isUseDefaultIndex
                  defaultTabIndex={playthroughCategories.indexOf(
                    watch("category")
                  )}
                  contents={playthroughCategories.map((item, index) => ({
                    tabName: commonUtils.upFL(item),
                    prefix: (
                      <i
                        className={classNames(
                          styles.modal__dot,
                          styles[`modal__dot_${item}`]
                        )}
                      />
                    ),
                    onTabClick: () => categoryHandler(index),
                    addon:
                      item === "completed" && isCompleted && masteredButton,
                  }))}
                />
              </Scrollbar>
            </div>
            <div className={styles.modal__categorySelect}>
              <Dropdown
                isThroughPortal
                placeholder="Select..."
                getIndex={categoryHandler}
                overwriteValue={commonUtils.upFL(watch("category") || "")}
                list={playthroughCategories.map((item) =>
                  commonUtils.upFL(item)
                )}
              />
              {isCompleted && masteredButton}
            </div>
          </Field>
          <div className={styles.modal__inputs}>
            <Field label="Platform">
              <Dropdown
                isThroughPortal
                isWithReset
                placeholder="Select..."
                getIndex={(index) =>
                  setValue("platformId", game.platformIds[index])
                }
                overwriteValue={
                  systems?.find((item) => item._id === watch("platformId"))
                    ?.name || ""
                }
                list={
                  systems
                    ?.filter((sys) => game.platformIds.includes(sys._id))
                    .map((item) => item.name) || []
                }
              />
            </Field>
            {["completed", "played", "dropped"].includes(watch("category")) && (
              <>
                {categoriesWithDate.includes(watch("category")) && (
                  <Field label="Date">
                    <DatePicker
                      value={watch("date") || ""}
                      onChange={(value) =>
                        setValue("date", value, { shouldValidate: true })
                      }
                    />
                  </Field>
                )}
                <TextField
                  label="Game time"
                  helpText="h"
                  type="text"
                  inputMode="decimal"
                  placeholder="0"
                  {...register("time", {
                    setValueAs: (value) =>
                      value === "" || value == null ? undefined : Number(value),
                  })}
                  value={watch("time") || ""}
                />
              </>
            )}
          </div>
          <div
            className={classNames(styles.modal__comment, {
              [styles.modal__comment_hidden]: isWithoutComment,
            })}
          >
            <span className={styles.modal__label}>Comment</span>
            <Controller
              control={control}
              name="comment"
              render={({ field }) => (
                <RichEditor
                  ref={editorRef}
                  value={field.value || ""}
                  onChange={field.onChange}
                  placeholder="Enter comment..."
                  className={styles.modal__editor}
                  error={errors.comment}
                />
              )}
            />
          </div>
          <div className={styles.modal__controls}>
            <div
              className={classNames(styles.modal__toggles, {
                [styles.modal__toggles_hidden]: isWithoutComment,
              })}
            >
              <Controller
                control={control}
                name="isPublic"
                render={({ field }) => (
                  <ToggleSwitch
                    label="Show on the game page"
                    leftContent="No"
                    rightContent="Yes"
                    value={field.value ? "right" : "left"}
                    clickCallback={() => field.onChange(!field.value)}
                  />
                )}
              />
              <Controller
                control={control}
                name="isSpoiler"
                render={({ field }) => (
                  <ToggleSwitch
                    label="Contains spoilers"
                    leftContent="No"
                    rightContent="Yes"
                    value={field.value ? "right" : "left"}
                    clickCallback={() => field.onChange(!field.value)}
                  />
                )}
              />
            </div>
            <ButtonGroup
              buttons={[
                {
                  title: "Save",
                  color: ButtonColor.GREEN,
                  type: "submit",
                  disabled: !isValid || isFlushing,
                },
                {
                  title: "Delete",
                  color: ButtonColor.RED,
                  onClick: deleteHandler,
                  type: "button",
                  hidden: !playthroughId,
                },
              ]}
            />
          </div>
        </form>
      </div>
    </Box>
  );
};
