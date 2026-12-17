import { spawnSync } from "node:child_process";

const HOST = "31.57.201.233";
const LOCAL_PORT = 27017;
const REMOTE_PORT = 27017;

const TARGETS = {
  dev: "games_dev",
  main: "games",
} as const;

type Target = keyof typeof TARGETS;

const isTarget = (value: string): value is Target => value in TARGETS;

const requested = process.argv[2] ?? "dev";

if (!isTarget(requested)) {
  console.error(
    `Unknown target "${requested}". Use "dev" (default) or "main".`
  );
  process.exit(1);
}

const database = TARGETS[requested];

const result = spawnSync(
  "ssh",
  [
    "-f",
    "-N",
    "-o",
    "ExitOnForwardFailure=yes",
    "-o",
    "ServerAliveInterval=30",
    "-o",
    "ServerAliveCountMax=3",
    "-L",
    `${LOCAL_PORT}:localhost:${REMOTE_PORT}`,
    `root@${HOST}`,
  ],
  { stdio: "inherit" }
);

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

console.log(
  `Tunnel to ${HOST} is up on localhost:${LOCAL_PORT} (${requested})`
);
console.log(`Database: ${database}`);
console.log(
  `mongosh "mongodb://<user>:<password>@localhost:${LOCAL_PORT}/${database}?authSource=admin"`
);
