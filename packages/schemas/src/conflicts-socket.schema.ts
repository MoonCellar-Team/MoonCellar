import { z } from "zod";
import { ConflictSourceSchema, ConflictStateSchema } from "./conflicts.schema";

export const CONFLICTS_SOCKET_NAMESPACE = "/conflicts";

export enum ConflictsSocketEvent {
  CONFLICT_DECIDED = "conflict:decided",
  CONFLICTS_APPLIED = "conflicts:applied",
  CONFLICTS_REPARSED = "conflicts:reparsed",
}

export const ConflictDecidedEventSchema = z.object({
  source: ConflictSourceSchema,
  externalId: z.string(),
  state: ConflictStateSchema.describe("State after the decision"),
  decidedBy: z.string().nullable().describe("Admin who decided"),
});

export const ConflictsAppliedEventSchema = z.object({
  source: ConflictSourceSchema,
  externalIds: z
    .string()
    .array()
    .describe(
      "Entries whose decisions were written to games or returned to review"
    ),
});

export const ConflictsReparsedEventSchema = z.object({
  source: ConflictSourceSchema,
  externalIds: z
    .string()
    .array()
    .describe("Waiting conflicts whose candidates the re-parse rewrote"),
  error: z
    .string()
    .nullable()
    .describe("Why the re-parse stopped; null when it finished"),
});

export type IConflictDecidedEvent = z.infer<typeof ConflictDecidedEventSchema>;
export type IConflictsAppliedEvent = z.infer<
  typeof ConflictsAppliedEventSchema
>;
export type IConflictsReparsedEvent = z.infer<
  typeof ConflictsReparsedEventSchema
>;

export type IConflictsClientEvents = Record<string, never>;

export type IConflictsServerEvents = {
  [ConflictsSocketEvent.CONFLICT_DECIDED]: (
    event: IConflictDecidedEvent
  ) => void;
  [ConflictsSocketEvent.CONFLICTS_APPLIED]: (
    event: IConflictsAppliedEvent
  ) => void;
  [ConflictsSocketEvent.CONFLICTS_REPARSED]: (
    event: IConflictsReparsedEvent
  ) => void;
};
