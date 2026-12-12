import { Types } from "mongoose";
import {
  getCharacterDerivedFields,
  toCharacterAdultKeys,
} from "./character-derived";

describe("character derived fields", () => {
  const adultId = new Types.ObjectId();
  const adultKeys = toCharacterAdultKeys([adultId]);

  it("builds one key set from the adult game ids", () => {
    expect(adultKeys).toEqual(new Set([adultId.toString()]));
  });

  it("marks a character listed only when both name and slug are set", () => {
    expect(
      getCharacterDerivedFields({ name: "Alice", slug: "alice" }, adultKeys)
        .isListed
    ).toBe(true);
    expect(
      getCharacterDerivedFields({ name: "", slug: "alice" }, adultKeys).isListed
    ).toBe(false);
    expect(
      getCharacterDerivedFields({ name: "Alice", slug: null }, adultKeys)
        .isListed
    ).toBe(false);
  });

  it("marks a character adult when one of its game ids is an adult game", () => {
    const fields = getCharacterDerivedFields(
      {
        name: "Alice",
        slug: "alice",
        gameIds: [new Types.ObjectId(), adultId],
      },
      adultKeys
    );

    expect(fields.isAdult).toBe(true);
  });

  it("treats missing and non-array game ids as not adult", () => {
    expect(
      getCharacterDerivedFields({ name: "Alice", slug: "alice" }, adultKeys)
        .isAdult
    ).toBe(false);
    expect(
      getCharacterDerivedFields(
        { name: "Alice", slug: "alice", gameIds: adultId },
        adultKeys
      ).isAdult
    ).toBe(false);
  });

  it("defaults to an empty key set", () => {
    expect(
      getCharacterDerivedFields({
        name: "Alice",
        slug: "alice",
        gameIds: [adultId],
      }).isAdult
    ).toBe(false);
  });
});
