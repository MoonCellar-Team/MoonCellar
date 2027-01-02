import { useUpdateProfileMutation } from "@/src/lib/entities/user/api/user.mutations";
import { usePushSubscription } from "@/src/lib/entities/notification/model/usePushSubscription";
import { useAuthStore } from "@/src/lib/shared/store/auth.store";
import { useGeoStore } from "@/src/lib/shared/store/geo.store";
import { useSettingsStore } from "@/src/lib/shared/store/settings.store";
import { useInstallApp } from "@/src/lib/shared/hooks/useInstallApp";
import { ANDROID_APK_URL } from "@/src/lib/shared/utils/install.utils";
import { AvatarSettings } from "@/src/lib/shared/ui/AvatarSettings";
import { Button, ButtonColor } from "@/src/lib/shared/ui/Button";
import { UploadButton } from "@/src/lib/shared/ui/Fields";
import { Input } from "@/src/lib/shared/ui/Input";
import { RangeSelector } from "@/src/lib/shared/ui/RangeSelector";
import { Textarea } from "@/src/lib/shared/ui/Textarea";
import { ToggleSwitch } from "@/src/lib/shared/ui/ToggleSwitch";
import { toast } from "@/src/lib/shared/utils/toast.utils";
import { SectionTitle } from "@/src/lib/shared/ui/SectionTitle";
import { modal } from "@/src/lib/shared/ui/Modal";
import { SvgLock } from "@/src/lib/shared/ui/svg";
import {
  DELETE_ACCOUNT_MODAL_ID,
  DeleteAccountModal,
} from "@/src/lib/features/user/ui/DeleteAccountModal";
import { RaAccount } from "@/src/lib/features/user/ui/RaAccount";
import { SteamAccount } from "@/src/lib/features/user/ui/SteamAccount";
import { GameDevices } from "@/src/lib/features/user/ui/GameDevices";
import { TwoFactorSettings } from "@/src/lib/features/user/ui/TwoFactorSettings";
import { PROFILE_BLOCK_LABELS } from "@/src/lib/shared/constants/user.const";
import { zodResolver } from "@hookform/resolvers/zod";
import classNames from "classnames";
import Image from "next/image";
import { FC, useEffect, useMemo, useState } from "react";
import { SubmitHandler, useForm } from "react-hook-form";
import styles from "./Settings.module.scss";
import { settingsSchema, SettingsSchema } from "./settings.schema";
import {
  DEFAULT_BG_OPACITY,
  DISPLAY_NAME_MAX_LENGTH,
  IMutableNotificationType,
  IProfileBlock,
  IUpdateUserSettingsRequest,
  MUTABLE_NOTIFICATION_TYPES,
  NOTIFICATION_SETTING_LABELS,
} from "@mooncellar/schemas";

type SettingsPaneId =
  | "identity"
  | "appearance"
  | "blocks"
  | "security"
  | "connections"
  | "notifications"
  | "app"
  | "danger";

const DESCRIPTION_MAX_LENGTH = 450;

const hasOpenIdCallback = () => {
  if (typeof window === "undefined") return false;
  return [...new URLSearchParams(window.location.search).keys()].some((key) =>
    key.startsWith("openid.")
  );
};

interface SettingsProps {}

export const Settings: FC<SettingsProps> = ({}) => {
  const { profile } = useAuthStore();
  const { mutate: updateProfile, isPending } = useUpdateProfileMutation();
  const setBgOpacityPreview = useSettingsStore((s) => s.setBgOpacityPreview);
  const push = usePushSubscription();
  const installApp = useInstallApp();

  const [activePane, setActivePane] = useState<SettingsPaneId>("identity");
  const [tempAvatar, setTempAvatar] = useState<File>();
  const [background, setBackground] = useState<File>();
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (hasOpenIdCallback()) {
      setActivePane("connections");
    }
  }, []);

  useEffect(() => {
    if (!tempAvatar) {
      setAvatarPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(tempAvatar);
    setAvatarPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [tempAvatar]);

  const profileBgOpacity = profile?.settings?.bgOpacity ?? DEFAULT_BG_OPACITY;
  const blockedCountry = useGeoStore((s) => s.blockedCountry);
  const isGeoResolved = useGeoStore((s) => s.resolved);
  const isAdultSettingShown = isGeoResolved && !blockedCountry;

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<SettingsSchema>({
    resolver: zodResolver(settingsSchema),
    mode: "onBlur",
    defaultValues: {
      displayName: profile?.displayName ?? "",
      description: profile?.description ?? "",
      showAdultContent: !!profile?.settings?.showAdultContent,
      bgOpacity: Math.round(profileBgOpacity * 100),
      mutedNotifications: profile?.settings?.mutedNotifications ?? [],
      hiddenProfileBlocks: profile?.settings?.hiddenProfileBlocks ?? [],
      showNowPlaying: profile?.settings?.showNowPlaying !== false,
    },
  });

  useEffect(() => () => setBgOpacityPreview(undefined), [setBgOpacityPreview]);

  useEffect(() => {
    if (!profile) return;
    reset({
      displayName: profile.displayName ?? "",
      description: profile.description ?? "",
      showAdultContent: !!profile.settings?.showAdultContent,
      bgOpacity: Math.round(
        (profile.settings?.bgOpacity ?? DEFAULT_BG_OPACITY) * 100
      ),
      mutedNotifications: profile.settings?.mutedNotifications ?? [],
      hiddenProfileBlocks: profile.settings?.hiddenProfileBlocks ?? [],
      showNowPlaying: profile.settings?.showNowPlaying !== false,
    });
  }, [profile, reset]);

  const displayNameValue = watch("displayName") ?? "";
  const descriptionValue = watch("description") ?? "";
  const showAdultContent = watch("showAdultContent");
  const bgOpacity = watch("bgOpacity");
  const mutedNotifications = watch("mutedNotifications");
  const hiddenProfileBlocks = watch("hiddenProfileBlocks");
  const showNowPlaying = watch("showNowPlaying");

  const profileBlockKeys = useMemo(
    () => Object.keys(PROFILE_BLOCK_LABELS) as IProfileBlock[],
    []
  );

  const savedDisplayName = profile?.displayName?.trim() || "";
  const normalizedDisplayName = displayNameValue.trim();
  const savedDescription = profile?.description ?? "";
  const savedBgOpacityPercent = Math.round(profileBgOpacity * 100);
  const savedHiddenBlocks = profile?.settings?.hiddenProfileBlocks ?? [];
  const savedShowNowPlaying = profile?.settings?.showNowPlaying !== false;
  const savedMutedNotifications = profile?.settings?.mutedNotifications ?? [];
  const savedShowAdultContent = !!profile?.settings?.showAdultContent;

  const isIdentityDirty =
    normalizedDisplayName !== savedDisplayName ||
    descriptionValue !== savedDescription ||
    !!tempAvatar;

  const isAppearanceDirty = bgOpacity !== savedBgOpacityPercent || !!background;

  const isBlocksDirty =
    showNowPlaying !== savedShowNowPlaying ||
    hiddenProfileBlocks.length !== savedHiddenBlocks.length ||
    hiddenProfileBlocks.some((block) => !savedHiddenBlocks.includes(block));

  const isNotificationsDirty =
    mutedNotifications.length !== savedMutedNotifications.length ||
    mutedNotifications.some(
      (type) => !savedMutedNotifications.includes(type)
    ) ||
    (isAdultSettingShown && !!showAdultContent !== savedShowAdultContent);

  const totalBlocksCount = profileBlockKeys.length + 1;
  const visibleBlocksCount =
    (showNowPlaying !== false ? 1 : 0) +
    profileBlockKeys.filter((block) => !hiddenProfileBlocks.includes(block))
      .length;

  const enabledNotificationsCount = MUTABLE_NOTIFICATION_TYPES.filter(
    (type) => !mutedNotifications.includes(type)
  ).length;

  const connectedServicesCount =
    (profile?.steam ? 1 : 0) + (profile?.raUsername ? 1 : 0);

  const toggleProfileBlock = (block: IProfileBlock, isVisible: boolean) =>
    setValue(
      "hiddenProfileBlocks",
      isVisible
        ? hiddenProfileBlocks.filter((hidden) => hidden !== block)
        : [...hiddenProfileBlocks, block],
      { shouldDirty: true }
    );

  const toggleNotification = (
    type: IMutableNotificationType,
    isEnabled: boolean
  ) =>
    setValue(
      "mutedNotifications",
      isEnabled
        ? mutedNotifications.filter((muted) => muted !== type)
        : [...mutedNotifications, type],
      { shouldDirty: true }
    );

  const resetIdentity = () => {
    setValue("displayName", profile?.displayName ?? "", { shouldDirty: false });
    setValue("description", profile?.description ?? "", { shouldDirty: false });
    setTempAvatar(undefined);
  };

  const resetAppearance = () => {
    setValue("bgOpacity", savedBgOpacityPercent, { shouldDirty: false });
    setBackground(undefined);
    setBgOpacityPreview(undefined);
  };

  const resetBlocks = () => {
    setValue("hiddenProfileBlocks", savedHiddenBlocks, { shouldDirty: false });
    setValue("showNowPlaying", savedShowNowPlaying, { shouldDirty: false });
  };

  const resetNotifications = () => {
    setValue("mutedNotifications", savedMutedNotifications, {
      shouldDirty: false,
    });
    setValue("showAdultContent", savedShowAdultContent, { shouldDirty: false });
  };

  const onSubmit: SubmitHandler<SettingsSchema> = (data) => {
    if (!profile) return;

    const settings: IUpdateUserSettingsRequest = {};

    if (
      isAdultSettingShown &&
      !!data.showAdultContent !== !!profile.settings?.showAdultContent
    ) {
      settings.showAdultContent = !!data.showAdultContent;
    }

    if (data.bgOpacity / 100 !== profileBgOpacity) {
      settings.bgOpacity = data.bgOpacity / 100;
    }

    if (
      data.hiddenProfileBlocks.length !== savedHiddenBlocks.length ||
      data.hiddenProfileBlocks.some(
        (block) => !savedHiddenBlocks.includes(block)
      )
    ) {
      settings.hiddenProfileBlocks = data.hiddenProfileBlocks;
    }

    if (data.showNowPlaying !== savedShowNowPlaying) {
      settings.showNowPlaying = data.showNowPlaying !== false;
    }

    if (
      data.mutedNotifications.length !== savedMutedNotifications.length ||
      data.mutedNotifications.some(
        (type) => !savedMutedNotifications.includes(type)
      )
    ) {
      settings.mutedNotifications = data.mutedNotifications;
    }

    const nextDisplayName = data.displayName?.trim() || null;
    const prevDisplayName = profile.displayName?.trim() || null;

    const nextDescription = data.description ?? "";
    const prevDescription = profile.description ?? "";

    const hasUpdates =
      nextDisplayName !== prevDisplayName ||
      nextDescription !== prevDescription ||
      !!tempAvatar ||
      !!background ||
      !!Object.keys(settings).length;

    if (!hasUpdates) return;

    updateProfile(
      {
        userId: profile._id,
        ...(nextDisplayName !== prevDisplayName && {
          displayName: nextDisplayName,
        }),
        ...(nextDescription !== prevDescription && {
          description: nextDescription,
        }),
        ...(tempAvatar && { avatar: tempAvatar }),
        ...(background && { background }),
        ...(!!Object.keys(settings).length && { settings }),
      },
      {
        onSuccess: () => {
          toast.success({ description: "Saved successfully" });
          setTempAvatar(undefined);
          setBackground(undefined);
          setBgOpacityPreview(undefined);
        },
      }
    );
  };

  const backgroundFileName = profile?.background
    ? profile.background.split("/").pop()
    : null;

  const previewName = normalizedDisplayName || profile?.userName || "";
  const previewAvatar =
    avatarPreviewUrl || profile?.avatar || "/images/user.png";

  return (
    <form className={styles.container} onSubmit={handleSubmit(onSubmit)}>
      <div className={styles.header}>
        <SectionTitle>Profile Settings</SectionTitle>
        {profile?.userName && (
          <span className={styles.signedInBadge}>
            Signed in as @{profile.userName}
          </span>
        )}
      </div>

      <div className={styles.split}>
        <nav className={styles.subnav} aria-label="Settings sections">
          <div className={styles.subnav__group}>Profile</div>
          <button
            type="button"
            className={classNames(styles.subnav__btn, {
              [styles.subnav__btn_active]: activePane === "identity",
            })}
            aria-current={activePane === "identity" ? "page" : undefined}
            onClick={() => setActivePane("identity")}
          >
            <span>Public identity</span>
            {isIdentityDirty && (
              <span
                className={styles.dot}
                aria-label="Unsaved changes"
                title="Unsaved changes"
              />
            )}
          </button>

          <button
            type="button"
            className={classNames(styles.subnav__btn, {
              [styles.subnav__btn_active]: activePane === "appearance",
            })}
            aria-current={activePane === "appearance" ? "page" : undefined}
            onClick={() => setActivePane("appearance")}
          >
            <span>Appearance</span>
            <span className={styles.subnav__metaWrap}>
              {isAppearanceDirty && (
                <span className={styles.dot} aria-label="Unsaved changes" />
              )}
              <span className={styles.subnav__meta}>{bgOpacity}%</span>
            </span>
          </button>

          <button
            type="button"
            className={classNames(styles.subnav__btn, {
              [styles.subnav__btn_active]: activePane === "blocks",
            })}
            aria-current={activePane === "blocks" ? "page" : undefined}
            onClick={() => setActivePane("blocks")}
          >
            <span>Profile blocks</span>
            <span className={styles.subnav__metaWrap}>
              {isBlocksDirty && (
                <span className={styles.dot} aria-label="Unsaved changes" />
              )}
              <span className={styles.subnav__meta}>
                {visibleBlocksCount}/{totalBlocksCount}
              </span>
            </span>
          </button>

          <div className={styles.subnav__group}>Account</div>
          <button
            type="button"
            className={classNames(styles.subnav__btn, {
              [styles.subnav__btn_active]: activePane === "security",
            })}
            aria-current={activePane === "security" ? "page" : undefined}
            onClick={() => setActivePane("security")}
          >
            <span>Email &amp; 2FA</span>
          </button>

          <button
            type="button"
            className={classNames(styles.subnav__btn, {
              [styles.subnav__btn_active]: activePane === "connections",
            })}
            aria-current={activePane === "connections" ? "page" : undefined}
            onClick={() => setActivePane("connections")}
          >
            <span>Connections</span>
            <span className={styles.subnav__meta}>
              {connectedServicesCount}
            </span>
          </button>

          <button
            type="button"
            className={classNames(styles.subnav__btn, {
              [styles.subnav__btn_active]: activePane === "notifications",
            })}
            aria-current={activePane === "notifications" ? "page" : undefined}
            onClick={() => setActivePane("notifications")}
          >
            <span>Notifications</span>
            <span className={styles.subnav__metaWrap}>
              {isNotificationsDirty && (
                <span className={styles.dot} aria-label="Unsaved changes" />
              )}
              <span className={styles.subnav__meta}>
                {enabledNotificationsCount}/{MUTABLE_NOTIFICATION_TYPES.length}
              </span>
            </span>
          </button>

          <button
            type="button"
            className={classNames(styles.subnav__btn, {
              [styles.subnav__btn_active]: activePane === "app",
            })}
            aria-current={activePane === "app" ? "page" : undefined}
            onClick={() => setActivePane("app")}
          >
            <span>App</span>
          </button>

          <button
            type="button"
            className={classNames(
              styles.subnav__btn,
              styles.subnav__btn_danger,
              {
                [styles.subnav__btn_active]: activePane === "danger",
              }
            )}
            aria-current={activePane === "danger" ? "page" : undefined}
            onClick={() => setActivePane("danger")}
          >
            <span>Danger zone</span>
          </button>
        </nav>

        <div className={styles.panes}>
          {activePane === "identity" && (
            <section className={styles.pane} aria-label="Public identity">
              <div className={styles.pane__head}>
                <div>
                  <h2 className={styles.pane__title}>Public identity</h2>
                  <p className={styles.pane__note}>
                    Your avatar, display Name and bio shown to everyone.
                  </p>
                </div>
                {profile?.userName && (
                  <span className={styles.handlePill}>
                    <SvgLock size="12" style={{ color: "inherit" }} />@
                    {profile.userName}
                  </span>
                )}
              </div>

              <div className={styles.identity}>
                <div className={styles.identity__avatar}>
                  <AvatarSettings
                    tempAvatar={tempAvatar}
                    setTempAvatar={setTempAvatar}
                  />
                </div>
                <div className={styles.identity__fields}>
                  <div className={styles.field}>
                    <div className={styles.field__head}>
                      <label htmlFor="displayName">Name</label>
                      <span className={styles.field__count}>
                        {displayNameValue.length} / {DISPLAY_NAME_MAX_LENGTH}
                      </span>
                    </div>
                    <Input
                      id="displayName"
                      maxLength={DISPLAY_NAME_MAX_LENGTH}
                      placeholder={profile?.userName}
                      className={styles.input}
                      containerClassname={styles.input}
                      {...register("displayName")}
                      error={errors.displayName}
                    />
                    <span className={styles.field__hint}>
                      Shown on your profile and in comments. Leave blank to
                      display <b>{profile?.userName}</b>.
                    </span>
                  </div>
                </div>
              </div>

              <div className={styles.field}>
                <div className={styles.field__head}>
                  <label htmlFor="description">Description</label>
                  <span className={styles.field__count}>
                    {descriptionValue.length} / {DESCRIPTION_MAX_LENGTH}
                  </span>
                </div>
                <Textarea
                  id="description"
                  maxLength={DESCRIPTION_MAX_LENGTH}
                  className={styles.input}
                  classNameField={styles.input}
                  error={errors.description}
                  {...register("description")}
                />
              </div>

              <div className={styles.preview}>
                <span className={styles.preview__eyebrow}>Live preview</span>
                <div className={styles.preview__grid}>
                  <div className={styles.preview__card}>
                    <span className={styles.preview__kind}>Profile header</span>
                    <div className={styles.preview__profile}>
                      <Image
                        src={previewAvatar}
                        alt={previewName}
                        width={40}
                        height={40}
                        unoptimized
                        className={styles.preview__avatar}
                      />
                      <div className={styles.preview__text}>
                        <span className={styles.preview__name}>
                          {previewName}
                        </span>
                        <span className={styles.preview__handle}>
                          @{profile?.userName}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className={styles.preview__card}>
                    <span className={styles.preview__kind}>Comment</span>
                    <div className={styles.preview__comment}>
                      <Image
                        src={previewAvatar}
                        alt={previewName}
                        width={28}
                        height={28}
                        unoptimized
                        className={styles.preview__avatarSm}
                      />
                      <div className={styles.preview__text}>
                        <div className={styles.preview__commentHead}>
                          <span className={styles.preview__nameSm}>
                            {previewName}
                          </span>
                          <span className={styles.preview__meta}>Just now</span>
                        </div>
                        <span className={styles.preview__body}>
                          Loved the soundtrack and atmosphere in this one.
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className={styles.pane__footer}>
                {isIdentityDirty && (
                  <Button
                    type="button"
                    color={ButtonColor.GHOST}
                    disabled={isPending}
                    onClick={resetIdentity}
                  >
                    Reset
                  </Button>
                )}
                <Button
                  type="submit"
                  color={ButtonColor.ACCENT}
                  disabled={!isIdentityDirty || isPending}
                >
                  {isPending ? "Saving…" : "Save identity"}
                </Button>
              </div>
            </section>
          )}

          {activePane === "appearance" && (
            <section className={styles.pane} aria-label="Appearance">
              <div className={styles.pane__head}>
                <div>
                  <h2 className={styles.pane__title}>Appearance</h2>
                  <p className={styles.pane__note}>
                    Customise your profile backdrop and dim overlay.
                  </p>
                </div>
              </div>

              <div className={styles.field}>
                <span className={styles.label}>Background</span>
                {backgroundFileName && (
                  <span className={styles.fileName}>
                    Current: {backgroundFileName}
                  </span>
                )}
                <UploadButton
                  label="Choose background"
                  onFile={setBackground}
                  fileName={background ? `New: ${background.name}` : null}
                  isFullWidthOnMobile
                />
              </div>

              <RangeSelector
                defaultValue={bgOpacity}
                callback={(val) => setBgOpacityPreview(val / 100)}
                finalCallback={(val) =>
                  setValue("bgOpacity", val, { shouldDirty: true })
                }
                min={0}
                max={100}
                text="Background dim"
                isWithValue
                formatValue={(value) => `${value}%`}
                step={1}
              />

              <div className={styles.pane__footer}>
                {isAppearanceDirty && (
                  <Button
                    type="button"
                    color={ButtonColor.GHOST}
                    disabled={isPending}
                    onClick={resetAppearance}
                  >
                    Reset
                  </Button>
                )}
                <Button
                  type="submit"
                  color={ButtonColor.ACCENT}
                  disabled={!isAppearanceDirty || isPending}
                >
                  {isPending ? "Saving…" : "Save appearance"}
                </Button>
              </div>
            </section>
          )}

          {activePane === "blocks" && (
            <section className={styles.pane} aria-label="Profile blocks">
              <div className={styles.pane__head}>
                <div>
                  <h2 className={styles.pane__title}>Profile blocks</h2>
                  <p className={styles.pane__note}>
                    Choose which sections visitors see on your profile page.
                  </p>
                </div>
              </div>

              <div className={styles.toggles}>
                <div className={styles.prefRow}>
                  <ToggleSwitch
                    label="Show currently playing game"
                    hint="Displays your active game session from MoonCellarHub or Steam on your profile. For Steam sessions to appear, set both My profile and Game details to Public in Steam privacy settings."
                    checked={showNowPlaying !== false}
                    onChange={(value) =>
                      setValue("showNowPlaying", value, { shouldDirty: true })
                    }
                  />
                </div>
                {profileBlockKeys.map((block) => (
                  <div key={block} className={styles.prefRow}>
                    <ToggleSwitch
                      label={PROFILE_BLOCK_LABELS[block]}
                      checked={!hiddenProfileBlocks.includes(block)}
                      onChange={(value) => toggleProfileBlock(block, value)}
                    />
                  </div>
                ))}
              </div>

              <div className={styles.pane__footer}>
                {isBlocksDirty && (
                  <Button
                    type="button"
                    color={ButtonColor.GHOST}
                    disabled={isPending}
                    onClick={resetBlocks}
                  >
                    Reset
                  </Button>
                )}
                <Button
                  type="submit"
                  color={ButtonColor.ACCENT}
                  disabled={!isBlocksDirty || isPending}
                >
                  {isPending ? "Saving…" : "Save visibility"}
                </Button>
              </div>
            </section>
          )}

          {activePane === "security" && (
            <section className={styles.pane} aria-label="Email and 2FA">
              <div className={styles.pane__head}>
                <div>
                  <h2 className={styles.pane__title}>
                    Email &amp; Two-factor sign-in
                  </h2>
                  <p className={styles.pane__note}>
                    Sign-in credentials and verification methods.
                  </p>
                </div>
              </div>

              <div className={styles.credentials}>
                <div className={styles.field}>
                  <span className={styles.label}>Email</span>
                  <div className={styles.readonlyRow}>
                    <span>{profile?.email}</span>
                  </div>
                </div>
                <div className={styles.field}>
                  <span className={styles.label}>Username (locked)</span>
                  <div className={styles.readonlyRow}>
                    <SvgLock size="12" style={{ color: "inherit" }} />
                    <span>{profile?.userName}</span>
                  </div>
                  <span className={styles.field__hint}>
                    Used for your profile URL (/user/{profile?.userName}) and
                    sign-in. Cannot be changed.
                  </span>
                </div>
              </div>

              <div className={styles.subcard}>
                <div className={styles.subcard__head}>
                  <h3 className={styles.subcard__title}>Two-factor sign-in</h3>
                  <span className={styles.instantTag}>Instant</span>
                </div>
                <TwoFactorSettings />
              </div>
            </section>
          )}

          <section
            className={classNames(styles.pane, {
              [styles.pane_hidden]: activePane !== "connections",
            })}
            aria-label="Connections and devices"
            aria-hidden={activePane !== "connections"}
          >
            <div className={styles.pane__head}>
              <div>
                <h2 className={styles.pane__title}>
                  Connections &amp; Devices
                </h2>
                <p className={styles.pane__note}>
                  All actions here take effect immediately.
                </p>
              </div>
            </div>

            <div className={styles.subcard}>
              <div className={styles.subcard__head}>
                <h3 className={styles.subcard__title}>Steam</h3>
                <span className={styles.instantTag}>Instant</span>
              </div>
              <SteamAccount />
            </div>

            {activePane === "connections" && (
              <>
                <div className={styles.subcard}>
                  <div className={styles.subcard__head}>
                    <h3 className={styles.subcard__title}>RetroAchievements</h3>
                    <span className={styles.instantTag}>Instant</span>
                  </div>
                  <RaAccount />
                </div>

                <div className={styles.subcard}>
                  <div className={styles.subcard__head}>
                    <h3 className={styles.subcard__title}>Game devices</h3>
                    <span className={styles.instantTag}>Instant</span>
                  </div>
                  <GameDevices />
                </div>
              </>
            )}
          </section>

          {activePane === "notifications" && (
            <section
              className={styles.pane}
              aria-label="Notifications and content"
            >
              <div className={styles.pane__head}>
                <div>
                  <h2 className={styles.pane__title}>
                    Notifications &amp; Content
                  </h2>
                  <p className={styles.pane__note}>
                    Choose which alerts reach you
                    {isAdultSettingShown
                      ? " and whether adult content is shown."
                      : "."}
                  </p>
                </div>
              </div>

              {push.state !== "unavailable" && push.state !== "checking" && (
                <div className={styles.subcard}>
                  <div className={styles.subcard__head}>
                    <h3 className={styles.subcard__title}>This device</h3>
                    <span className={styles.instantTag}>Instant</span>
                  </div>
                  <div className={styles.prefRow}>
                    <ToggleSwitch
                      label="Push notifications on this device"
                      hint={
                        push.state === "denied"
                          ? "Blocked in the browser settings for this site."
                          : push.state === "tab"
                            ? "This browser has no push service: notifications arrive only while a MoonCellar tab is open."
                            : "Replies, comments on your reviews, request decisions and wishlist releases."
                      }
                      checked={push.state === "on" || push.state === "tab"}
                      isDisabled={
                        push.state === "busy" || push.state === "denied"
                      }
                      onChange={(value) =>
                        value ? push.enable() : push.disable()
                      }
                    />
                  </div>
                </div>
              )}

              <div className={styles.toggles}>
                {MUTABLE_NOTIFICATION_TYPES.map((type) => (
                  <div key={type} className={styles.prefRow}>
                    <ToggleSwitch
                      label={NOTIFICATION_SETTING_LABELS[type]}
                      checked={!mutedNotifications.includes(type)}
                      onChange={(value) => toggleNotification(type, value)}
                    />
                  </div>
                ))}
                {isAdultSettingShown && (
                  <div
                    className={classNames(
                      styles.prefRow,
                      styles.prefRow_separated
                    )}
                  >
                    <ToggleSwitch
                      label="Show adult content"
                      checked={!!showAdultContent}
                      onChange={(value) =>
                        setValue("showAdultContent", value, {
                          shouldDirty: true,
                        })
                      }
                    />
                  </div>
                )}
              </div>

              <div className={styles.pane__footer}>
                {isNotificationsDirty && (
                  <Button
                    type="button"
                    color={ButtonColor.GHOST}
                    disabled={isPending}
                    onClick={resetNotifications}
                  >
                    Reset
                  </Button>
                )}
                <Button
                  type="submit"
                  color={ButtonColor.ACCENT}
                  disabled={!isNotificationsDirty || isPending}
                >
                  {isPending ? "Saving…" : "Save preferences"}
                </Button>
              </div>
            </section>
          )}

          {activePane === "app" && (
            <section className={styles.pane} aria-label="App">
              <div className={styles.pane__head}>
                <div>
                  <h2 className={styles.pane__title}>App</h2>
                  <p className={styles.pane__note}>
                    Install MoonCellar on your device for quick access.
                  </p>
                </div>
              </div>

              <div className={styles.section}>
                {installApp.isInstalled ? (
                  <span className={styles.note}>
                    You are using the installed MoonCellar app.
                  </span>
                ) : installApp.canInstall ? (
                  <div className={styles.prefRow}>
                    <span className={styles.note}>
                      Install MoonCellar as an app on this device.
                    </span>
                    <Button type="button" onClick={installApp.install}>
                      Install
                    </Button>
                  </div>
                ) : (
                  <span className={styles.note}>
                    To install MoonCellar as an app, open the browser menu and
                    choose Install or Add to Home screen. In Firefox this is the
                    way to get it without an address bar.
                  </span>
                )}
                <span className={styles.note}>
                  On Android you can also{" "}
                  <a href={ANDROID_APK_URL} target="_blank" rel="noreferrer">
                    download the APK
                  </a>
                  . Chrome opens it without an address bar; if your default
                  browser is Firefox, install from Firefox instead.
                </span>
              </div>
            </section>
          )}

          {activePane === "danger" && (
            <section className={styles.pane} aria-label="Danger zone">
              <div className={styles.pane__head}>
                <div>
                  <h2 className={styles.pane__title}>Danger zone</h2>
                  <p className={styles.pane__note}>
                    Irreversible actions that permanently affect your account.
                  </p>
                </div>
              </div>

              <div className={styles.dangerCard}>
                <div className={styles.dangerCard__text}>
                  <span className={styles.dangerCard__title}>
                    Delete account
                  </span>
                  <span className={styles.note}>
                    Delete your account and everything in it. This cannot be
                    undone.
                  </span>
                </div>
                <Button
                  type="button"
                  color={ButtonColor.RED}
                  onClick={() =>
                    modal.open(<DeleteAccountModal />, {
                      id: DELETE_ACCOUNT_MODAL_ID,
                    })
                  }
                >
                  Delete account
                </Button>
              </div>
            </section>
          )}
        </div>
      </div>
    </form>
  );
};
