import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { StorybookConfig } from "@storybook/nextjs-vite";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const monorepoRoot = join(appRoot, "../..");
const webUiRoot = join(monorepoRoot, "vendor/mooncellar-ui-kit/web-ui");

const config: StorybookConfig = {
  framework: {
    name: "@storybook/nextjs-vite",
    options: { nextConfigPath: join(appRoot, "next.config.mjs") },
  },
  core: { disableTelemetry: true },
  stories: [
    "../src/lib/shared/ui/**/*.stories.tsx",
    "../../../vendor/mooncellar-ui-kit/web-ui/src/**/*.stories.tsx",
  ],
  staticDirs: ["../public"],
  viteFinal: async (viteConfig) => ({
    ...viteConfig,
    resolve: {
      ...viteConfig.resolve,
      alias: {
        ...viteConfig.resolve?.alias,
        "@": appRoot,
        "@mooncellar/web-ui": join(webUiRoot, "src"),
      },
    },
    css: {
      ...viteConfig.css,
      preprocessorOptions: {
        scss: {
          loadPaths: [
            join(appRoot, "src/lib/app/styles"),
            join(webUiRoot, "styles"),
          ],
          additionalData: '@use "index.scss" as *;',
        },
      },
    },
  }),
};

export default config;
