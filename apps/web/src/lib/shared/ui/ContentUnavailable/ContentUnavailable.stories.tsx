import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ContentUnavailable } from "./ContentUnavailable";

const meta = {
  title: "Shared/ContentUnavailable",
  component: ContentUnavailable,
  decorators: [
    (Story) => (
      <div style={{ minHeight: "70vh", display: "flex", flexDirection: "column" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ContentUnavailable>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
