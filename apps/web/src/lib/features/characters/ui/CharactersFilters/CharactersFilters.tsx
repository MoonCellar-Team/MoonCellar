import { FC, useEffect, useMemo, useState } from "react";
import { IGetCharactersCatalogueRequest } from "@mooncellar/schemas";
import { useCharacterFilterOptionsQuery } from "@/src/lib/entities/character/api/character.queries";
import {
  parseCharactersQuery,
  pushCharactersQuery,
} from "@/src/lib/features/characters/model/characters-query.utils";
import { useAdvancedRouter } from "@/src/lib/shared/hooks/useAdvancedRouter";
import { useExpandStore } from "@/src/lib/shared/store/expand.store";
import { ButtonColor } from "@/src/lib/shared/ui/Button";
import { ButtonGroup } from "@/src/lib/shared/ui/Button/ButtonGroup";
import { Dropdown } from "@/src/lib/shared/ui/Dropdown";
import { FilterGroup } from "@/src/lib/shared/ui/FilterGroup";
import { Input } from "@/src/lib/shared/ui/Input";
import {
  ISortControlOption,
  SortControl,
} from "@/src/lib/shared/ui/SortControl";
import styles from "./CharactersFilters.module.scss";

const FILTERS_ID = "characters-filters";
const ANY = "Any";

export const CHARACTER_SORT_OPTIONS: ISortControlOption<
  NonNullable<IGetCharactersCatalogueRequest["sortBy"]>
>[] = [
  { value: "name", label: "Name" },
  { value: "updatedAt", label: "Recently updated" },
];

interface IFilterSelectProps {
  title: string;
  values: string[];
  value?: string;
  placeholder: string;
  isWithSearch?: boolean;
  onChange: (value?: string) => void;
}

const FilterSelect: FC<IFilterSelectProps> = ({
  title,
  values,
  value,
  placeholder,
  isWithSearch,
  onChange,
}) => {
  const list = useMemo(() => [ANY, ...values], [values]);

  return (
    <FilterGroup title={title}>
      <Dropdown
        isThroughPortal={false}
        isWithReset
        isWithSearch={isWithSearch}
        overflowRootId={FILTERS_ID}
        list={list}
        overwriteValue={value ?? ANY}
        placeholder={placeholder}
        getIndex={(index) => onChange(index === 0 ? undefined : list[index])}
      />
    </FilterGroup>
  );
};

export const CharactersFilters: FC = () => {
  const { query, queryString } = useAdvancedRouter();
  const { expanded, setExpanded } = useExpandStore();
  const { data: options } = useCharacterFilterOptionsQuery();

  const [filters, setFilters] = useState<IGetCharactersCatalogueRequest>(() =>
    parseCharactersQuery(query)
  );

  useEffect(() => {
    setFilters(parseCharactersQuery(new URLSearchParams(queryString)));
  }, [queryString]);

  const apply = () => {
    pushCharactersQuery({ ...filters, page: 1 });
    setExpanded(expanded?.filter((position) => position !== "left") || []);
  };

  return (
    <div className={styles.filters} id={FILTERS_ID}>
      <SortControl
        label="Sort by"
        options={CHARACTER_SORT_OPTIONS}
        sortBy={filters.sortBy ?? "name"}
        sortOrder={filters.sortOrder ?? "asc"}
        placeholder="Name"
        overflowRootId={FILTERS_ID}
        isThroughPortal={false}
        onChange={(sortBy, sortOrder) =>
          setFilters((current) => ({
            ...current,
            sortBy: sortBy ?? "name",
            sortOrder,
          }))
        }
      />
      <FilterGroup title="Character name">
        <Input
          containerStyles={{ width: "100%" }}
          placeholder="Enter character name..."
          value={filters.search ?? ""}
          onKeyDown={(event) => event.key === "Enter" && apply()}
          onChange={(event) =>
            setFilters((current) => ({
              ...current,
              search: event.target.value,
            }))
          }
        />
      </FilterGroup>
      <FilterSelect
        title="Gender"
        values={options?.genders ?? []}
        value={filters.gender}
        placeholder="Any gender"
        onChange={(gender) =>
          setFilters((current) => ({ ...current, gender }))
        }
      />
      <FilterSelect
        title="Species"
        values={options?.species ?? []}
        value={filters.species}
        placeholder="Any species"
        isWithSearch
        onChange={(species) =>
          setFilters((current) => ({ ...current, species }))
        }
      />
      <FilterSelect
        title="Country"
        values={options?.countries ?? []}
        value={filters.country}
        placeholder="Any country"
        isWithSearch
        onChange={(country) =>
          setFilters((current) => ({ ...current, country }))
        }
      />
      <ButtonGroup
        wrapperClassName={styles.filters__buttons}
        wrapperStyle={{ width: "100%" }}
        buttons={[
          {
            title: "Filter characters",
            color: ButtonColor.ACCENT,
            onClick: apply,
          },
          {
            title: "Clear filters",
            color: ButtonColor.RED,
            onClick: () => setFilters({}),
          },
        ]}
      />
    </div>
  );
};
