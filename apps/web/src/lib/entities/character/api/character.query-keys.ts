import {
  IGetAdminCharacters,
  IGetCharactersCatalogueRequest,
} from "@mooncellar/schemas";

export const characterQueryKeys = {
  all: ["characters"] as const,
  search: (search: string) =>
    [...characterQueryKeys.all, "search", search] as const,
  admin: (params: IGetAdminCharacters) =>
    [...characterQueryKeys.all, "admin", params] as const,
  catalogue: (params: IGetCharactersCatalogueRequest) =>
    [...characterQueryKeys.all, "catalogue", params] as const,
  filters: () => [...characterQueryKeys.all, "filters"] as const,
  aiDrafts: () => [...characterQueryKeys.all, "ai-drafts"] as const,
};
