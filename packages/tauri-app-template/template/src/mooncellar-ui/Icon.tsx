export type IconName =
  | "stars"
  | "bag"
  | "road"
  | "bolt"
  | "play"
  | "stop"
  | "clock"
  | "power"
  | "info"
  | "sliders"
  | "volume"
  | "user"
  | "check";

const PATHS: Record<IconName, string> = {
  stars:
    "M6.50 4.20L7.51 6.62L10.11 6.83L8.13 8.53L8.73 11.07L6.50 9.71L4.27 11.07L4.87 8.53L2.89 6.83L5.49 6.62ZM17.50 4.20L18.51 6.62L21.11 6.83L19.13 8.53L19.73 11.07L17.50 9.71L15.27 11.07L15.87 8.53L13.89 6.83L16.49 6.62ZM12.00 13.20L13.01 15.62L15.61 15.83L13.63 17.53L14.23 20.07L12.00 18.71L9.77 20.07L10.37 17.53L8.39 15.83L10.99 15.62Z",
  bag: "M2.5 12h10l-1 8h-8zM5.5 12v-1.5a2 2 0 0 1 4 0V12M12 7h9.5l-1 8H13M15 7V5.5a2 2 0 0 1 4 0V7",
  road: "M7 21L10.5 3M17 21L13.5 3M12 19v-2M12 13.5v-2M12 8V6.5",
  bolt: "M13 2L5 13h6l-1 9 8-11h-6z",
  play: "M7 4.5v15l12-7.5z",
  stop: "M6 6h12v12H6z",
  clock: "M12 6v6l4 2M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z",
  power: "M12 2v10M18.36 6.64a9 9 0 1 1-12.73 0",
  info: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01",
  sliders: "M4 6h16M4 12h16M4 18h16M9 4v4M15 10v4M11 16v4",
  volume: "M4 10h4l5-4v12l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20a7 7 0 0 1 14 0",
  check: "M5 13l4 4L19 7",
};

/** 24x24 outline SVG icon matching packages/port-ui and shared/ui/svg (stroke 1.8). */
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
