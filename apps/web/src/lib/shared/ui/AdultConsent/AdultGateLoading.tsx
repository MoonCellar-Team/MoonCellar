"use client";

import { Box } from "@/src/lib/shared/ui/Box";
import { Loader } from "@/src/lib/shared/ui/Loader";

export const AdultGateLoading = () => (
  <Box
    contentStyle={{
      minHeight: "var(--page-height-available)",
      display: "grid",
      placeItems: "center",
    }}
  >
    <Loader type="pulse" />
  </Box>
);
