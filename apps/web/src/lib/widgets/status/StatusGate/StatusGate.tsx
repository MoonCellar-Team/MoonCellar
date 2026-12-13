"use client";

import { FC, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { authAPI } from "@/src/lib/shared/api";
import { Loader } from "@/src/lib/shared/ui/Loader";
import {
  STATUS_SIGN_IN_PATH,
  getStatusSignInPath,
} from "@/src/lib/shared/utils/status-path.utils";
import styles from "./StatusGate.module.scss";

interface IStatusGateProps {
  state: "signedOut" | "expired";
  signInPath?: string;
}

export const StatusGate: FC<IStatusGateProps> = ({
  state,
  signInPath = STATUS_SIGN_IN_PATH,
}) => {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const signIn = () =>
      router.replace(
        getStatusSignInPath(
          window.location.pathname + window.location.search,
          signInPath
        )
      );

    if (state === "signedOut") {
      signIn();
      return;
    }

    authAPI
      .refreshToken()
      .then(() => router.refresh())
      .catch(signIn);
  }, [state, pathname, router, signInPath]);

  return (
    <div className={styles.gate}>
      <Loader />
    </div>
  );
};
