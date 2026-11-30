import { describe, expect, it } from "bun:test";
import {
  CreateCustomListRequestSchema,
  UpdateCustomListRequestSchema,
} from "./custom-lists.schema";

describe("CreateCustomListRequestSchema", () => {
  it("creates every new list private unless the request says otherwise", () => {
    const created = CreateCustomListRequestSchema.parse({
      name: "Cozy winter evenings",
    });

    expect(created.isPrivate).toBe(true);
  });

  it("publishes a list when the request asks for it", () => {
    const created = CreateCustomListRequestSchema.parse({
      name: "Cozy winter evenings",
      isPrivate: false,
    });

    expect(created.isPrivate).toBe(false);
  });

  it("leaves an existing list's visibility alone when it is not sent", () => {
    const updated = UpdateCustomListRequestSchema.parse({ name: "Renamed" });

    expect(updated.isPrivate).toBeUndefined();
  });
});
