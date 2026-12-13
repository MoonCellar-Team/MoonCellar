import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import mongoose from "mongoose";

const CIPHER = "aes-256-gcm";

const keyFor = (jwtSecret) =>
  createHash("sha256").update(`${jwtSecret}:two-factor`).digest();

const decrypt = (value, jwtSecret) => {
  const [iv, tag, payload] = value
    .split(".")
    .map((part) => Buffer.from(part, "base64"));
  const decipher = createDecipheriv(CIPHER, keyFor(jwtSecret), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(payload), decipher.final()]).toString(
    "utf8"
  );
};

const encrypt = (value, jwtSecret) => {
  const iv = randomBytes(12);
  const cipher = createCipheriv(CIPHER, keyFor(jwtSecret), iv);
  const payload = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), payload]
    .map((part) => part.toString("base64"))
    .join(".");
};

const sourceKey = process.env.SRC_JWT_SECRET;
const targetKey = process.env.DST_JWT_SECRET;
const url = process.env.MONGO_CONNECTION_STRING;
const dbName = process.env.MONGO_DB_NAME || "games_dev";

if (!sourceKey || !targetKey || !url) {
  console.error(
    "SRC_JWT_SECRET, DST_JWT_SECRET and MONGO_CONNECTION_STRING are required"
  );
  process.exit(2);
}

if (dbName === "games") {
  console.error("refusing to rekey the production database");
  process.exit(2);
}

await mongoose.connect(url, { dbName, serverSelectionTimeoutMS: 15000 });

const users = mongoose.connection.db.collection("users");
const cursor = users.find({
  "twoFactor.totpSecretEncrypted": { $type: "string" },
});

let rekeyed = 0;
let alreadyTarget = 0;
let unreadable = 0;

for await (const user of cursor) {
  const value = user.twoFactor?.totpSecretEncrypted;

  try {
    decrypt(value, targetKey);
    alreadyTarget += 1;
    continue;
  } catch {
    // not encrypted with the target key yet
  }

  let plain;
  try {
    plain = decrypt(value, sourceKey);
  } catch {
    unreadable += 1;
    continue;
  }

  await users.updateOne(
    { _id: user._id },
    { $set: { "twoFactor.totpSecretEncrypted": encrypt(plain, targetKey) } }
  );
  rekeyed += 1;
}

console.log(JSON.stringify({ rekeyed, alreadyTarget, unreadable }));

await mongoose.disconnect();
