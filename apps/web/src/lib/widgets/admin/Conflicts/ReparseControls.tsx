import { FC } from "react";
import { IConflictSource } from "@mooncellar/schemas";
import { useReparseConflictsMutation } from "@/src/lib/entities/conflict/api";
import { Button } from "@/src/lib/shared/ui/Button";
import { toast } from "@/src/lib/shared/utils/toast.utils";
import { SOURCE_LABELS } from "./labels";
import styles from "./Conflicts.module.scss";

interface IReparseControlsProps {
  source?: IConflictSource;
}

export const ReparseControls: FC<IReparseControlsProps> = ({ source }) => {
  const { mutate, isPending } = useReparseConflictsMutation();

  const reparse = () =>
    mutate(source, {
      onSuccess: ({ message }) => toast.success({ description: message }),
    });

  return (
    <div className={styles.toolbar}>
      <p className={styles.status}>
        {source
          ? `Matches the catalogue against the ${SOURCE_LABELS[source]} conflicts still waiting for a decision; decisions and manual candidates stay.`
          : "Matches the catalogue against the waiting conflicts of every source that can re-parse; decisions and manual candidates stay."}
      </p>
      <Button disabled={isPending} onClick={reparse}>
        {isPending ? "Starting…" : "Re-parse"}
      </Button>
    </div>
  );
};
