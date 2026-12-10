import type { Types } from "mongoose";
import type {
  IConflictDirection,
  IConflictEntry,
  IConflictSource,
  IConflictSubject,
  IMatchReason,
} from "@mooncellar/schemas";
import type { IScoredCandidate } from "../../games/matching/game-matcher.types";

export interface IConflictRecord {
  externalId: string;
  externalName: string;
  reason: IMatchReason | null;
  candidates: (IScoredCandidate & {
    matchedTitle?: string | null;
    isManual?: boolean;
  })[];
  entries?: IConflictEntry[];
  externalData?: Record<string, unknown>;
}

export interface IConflictDecision {
  externalId: string;
  externalName: string;
  externalData: Record<string, unknown> | null;
  decision: "match" | "skip";
  winner: Types.ObjectId | null;
  winners: Types.ObjectId[];
  winnerEntryId: string | null;
}

export interface IConflictReparseOutcome {
  checked: number;
  changed: number;
  externalIds: string[];
}

export interface IConflictSourceHandler {
  source: IConflictSource;
  direction: IConflictDirection;
  isMultiMatch?: boolean;
  linkField: string;
  describe(
    externalId: string,
    externalData: Record<string, unknown> | null
  ): Promise<IConflictSubject | null>;
  apply(
    decisions: IConflictDecision[]
  ): Promise<Map<string, Types.ObjectId | null>>;
  reparse?(): Promise<IConflictReparseOutcome>;
  undo?(
    decision: Pick<IConflictDecision, "externalId" | "externalData" | "winners">
  ): Promise<void>;
}

export interface IConflictGameChanges {
  gameId: string;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
}
