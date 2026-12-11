import { z } from "zod";

export const CharacterIGDBSchema = z.object({
  characterId: z.number(),
  games: z.number().array().optional(),
  mug_shot: z.number().nullable().optional(),
  character_gender: z.number().nullable().optional(),
  character_species: z.number().nullable().optional(),
  url: z.string().nullable().optional(),
  checksum: z.string().nullable().optional(),
});

export const CHARACTER_ROLES = ["main", "primary", "side", "appears"] as const;

export const CharacterRoleSchema = z
  .enum(CHARACTER_ROLES)
  .describe("main is the protagonist, primary a main character");

export const CharacterGameRoleSchema = z.object({
  gameId: z.string(),
  role: CharacterRoleSchema,
});

export const CharacterVndbSchema = z.object({
  characterId: z.string(),
  vns: z.string().array(),
  spoilerVns: z.string().array().optional(),
  image: z.string().nullable().optional(),
  roles: z
    .record(z.string(), CharacterRoleSchema)
    .optional()
    .describe("Role in each VN by VNDB id: main is the protagonist"),
});

export const CharacterTraitSchema = z.object({
  group: z.string(),
  name: z.string(),
  isSpoiler: z.boolean(),
});

export const CharacterSchema = z.object({
  _id: z.string(),
  name: z.string(),
  slug: z.string(),
  akas: z.string().array().optional(),
  spoilerAkas: z.string().array().optional(),
  description: z.string().nullable().optional(),
  gender: z.string().nullable().optional(),
  species: z.string().nullable().optional(),
  countryName: z.string().nullable().optional(),
  mugShot: z.string().nullable().optional(),
  isExplicitImage: z.boolean().optional(),
  traits: CharacterTraitSchema.array().optional(),
  gameIds: z.string().array().optional(),
  spoilerGameIds: z.string().array().optional(),
  roles: CharacterGameRoleSchema.array()
    .optional()
    .describe("Roles set by an admin, by game; they win over VNDB roles"),
  igdb: CharacterIGDBSchema.optional(),
  vndb: CharacterVndbSchema.optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const GetCharacterBySlugSchema = z.object({
  slug: z.string(),
});

export const GetCharactersRequestSchema = z.object({
  gameId: z
    .string()
    .describe("Return only characters appearing in this game")
    .optional(),
  ids: z.string().array().or(z.string()).describe("Character id(s)").optional(),
  search: z.string().describe("Search query for character name").optional(),
  take: z.coerce
    .number()
    .min(1)
    .max(500)
    .describe("Amount of characters to return")
    .default(50)
    .optional(),
  page: z.coerce.number().min(1).describe("Page number").default(1).optional(),
});

export const GetCharactersResponseSchema = CharacterSchema.array();

export const CHARACTERS_PAGE_SIZE = 60;

export const CharactersSortBySchema = z.enum(["name", "updatedAt"]);
export const CharactersSortOrderSchema = z.enum(["asc", "desc"]);

export const GetCharactersCatalogueRequestSchema = z.object({
  search: z.string().describe("Search query for character name").optional(),
  gender: z.string().describe("Exact gender").optional(),
  species: z.string().describe("Exact species").optional(),
  country: z.string().describe("Exact country name").optional(),
  sortBy: CharactersSortBySchema.default("name").optional(),
  sortOrder: CharactersSortOrderSchema.default("asc").optional(),
  take: z.coerce
    .number()
    .min(1)
    .max(100)
    .describe("Amount of characters to return")
    .default(CHARACTERS_PAGE_SIZE)
    .optional(),
  page: z.coerce.number().min(1).describe("Page number").default(1).optional(),
});

export const GetCharactersCatalogueResponseSchema = z.object({
  results: CharacterSchema.array(),
  total: z.number(),
});

export const GetCharacterFilterOptionsResponseSchema = z.object({
  genders: z.string().array(),
  species: z.string().array(),
  countries: z.string().array(),
});

export type IGetCharactersCatalogueRequest = z.infer<
  typeof GetCharactersCatalogueRequestSchema
>;
export type IGetCharactersCatalogueResponse = z.infer<
  typeof GetCharactersCatalogueResponseSchema
>;
export type IGetCharacterFilterOptionsResponse = z.infer<
  typeof GetCharacterFilterOptionsResponseSchema
>;

export type ICharacterIGDBField = z.infer<typeof CharacterIGDBSchema>;
export type ICharacterVndbField = z.infer<typeof CharacterVndbSchema>;
export type ICharacterTrait = z.infer<typeof CharacterTraitSchema>;
export const CharacterDetailSchema = CharacterSchema.extend({
  isAdult: z.boolean().optional(),
});

export type ICharacterDetailResponse = z.infer<typeof CharacterDetailSchema>;
export type ICharacterResponse = z.infer<typeof CharacterSchema>;
export type IGetCharactersRequest = z.infer<typeof GetCharactersRequestSchema>;
export type IGetCharacterBySlugRequest = z.infer<
  typeof GetCharacterBySlugSchema
>;
export type IGetCharactersResponse = z.infer<
  typeof GetCharactersResponseSchema
>;

export type ICharacterRole = z.infer<typeof CharacterRoleSchema>;
export type ICharacterGameRole = z.infer<typeof CharacterGameRoleSchema>;
