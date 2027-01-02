import z from "zod";
import {
  DISPLAY_NAME_MAX_LENGTH,
  MutableNotificationTypeSchema,
  ProfileBlockSchema,
} from "@mooncellar/schemas";

export const settingsSchema = z.object({
  displayName: z
    .string()
    .max(
      DISPLAY_NAME_MAX_LENGTH,
      `Name must be ${DISPLAY_NAME_MAX_LENGTH} characters or less`
    )
    .optional(),
  description: z
    .string()
    .max(450, "Description must be less than 450 characters")
    .optional(),
  showAdultContent: z.boolean().optional(),
  bgOpacity: z.number().min(0).max(100),
  mutedNotifications: MutableNotificationTypeSchema.array(),
  hiddenProfileBlocks: ProfileBlockSchema.array(),
  showNowPlaying: z.boolean().optional(),
});

export type SettingsSchema = z.infer<typeof settingsSchema>;
