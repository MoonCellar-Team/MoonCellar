# Table

The shared data table: column-based (or, with `layout="rows"`, row-aligned grid) layout with header sorting, drag-resizable columns,
client-side pagination, skeleton rows while loading and an empty state. On mobile, with `mobileHeadField`, it
switches to `MobileTable` — one card per row with that field as the card head.

## When to use

- Every tabular list, admin lists above all. Never a hand-written `<table>`: that silently
  loses resizing, sorting, the mobile layout and the shared loading/empty states.
- A list of rich cards (games, users) is a grid of cards, not a table.

## API

`T` is the row shape: each key is a column, each value an `ITableCell`
(`shared/types/table.type`).

| Prop                     | Type                                      | Default     | Purpose                                                                                  |
| ------------------------ | ----------------------------------------- | ----------- | ---------------------------------------------------------------------------------------- |
| `headers`                | `ITableHeaders<T>`                        | —           | One cell per column; key order is column order.                                          |
| `rows`                   | `ITableRows<T>`                           | —           | Data rows. `undefined` and `[]` show "List is empty"; skeleton rows are `isLoading`.     |
| `columnStyles`           | `Partial<Record<keyof T, CSSProperties>>` | —           | Per-column style; `width` becomes the flex basis.                                        |
| `initialSortingKey`      | `keyof T`                                 | —           | Column sorted on mount.                                                                  |
| `initialSortingOrder`    | `"asc" \| "desc"`                         | `"desc"`    | Initial order.                                                                           |
| `sortingCallback`        | `(key, order) => void`                    | —           | Server-side sorting: rows are shown as given and the callback reports header clicks.     |
| `onSortingReset`         | `() => void`                              | —           | A third click on the sorted column (desc → asc → off) clears the sorting and calls it.   |
| `isLoading`              | `boolean`                                 | —           | Draws the header row and eight skeleton rows in the table's own columns (kept for a minimum time). |
| `skeletonRowHeight`      | `CSSProperties["height"]`                 | `var(--padding-x10)` | Height of a skeleton row; pass the height the data rows take (72 for a game cover row). |
| `limit`                  | `number`                                  | `50`        | Rows per client page.                                                                    |
| `mobileHeadField`        | `keyof T`                                 | —           | Enables the mobile card layout; this field heads each card.                              |
| `isWithoutMobileSorting` | `boolean`                                 | —           | Hides the sort control in the mobile layout (always hidden with `sortingCallback`).      |
| `id`                     | `string`                                  | `"0"`       | Prefix of the column DOM ids used for resizing.                                          |
| `onRowClick`             | `(rowIndex: number) => void`              | —           | Makes whole rows clickable (pointer cursor); gets the row's index in `rows`.             |
| `rowClickExcludeKeys`    | `(keyof T)[]`                             | —           | Columns whose cells do not trigger `onRowClick` (actions, toggles, role pickers).        |
| `isWithoutSorting`       | `boolean`                                 | —           | Header clicks do nothing and no arrow shows; rows keep their order (mobile too).         |
| `getRowClassName`        | `(row, index) => string \| undefined`     | —           | Class added to every cell of a row (the card on mobile); `index` is the row's in `rows`. |
| `layout`                 | `"columns" \| "rows"`                     | `"columns"` | `"rows"`: one CSS grid, all cells of a row share one height. See below.                  |

`ITableCell`: `content` (string or node), `sortingValue` (used instead of `content` when
sorting), `onClick`, `className`, `style`, `id`, `isHidden` (a hidden header hides the column),
`isNotResizable` (header only), `isNotSortable` (header only: no arrow, clicks do not sort that
column), `title` (filled automatically for the mobile layout), `link`.

## Usage

```tsx
import { Table } from "@/src/lib/shared/ui/Table";

<Table
  mobileHeadField="name"
  isLoading={isLoading}
  initialSortingKey="rating"
  columnStyles={{ name: { width: "240px", minWidth: "180px" } }}
  headers={{ name: { content: "Game" }, rating: { content: "Rating" } }}
  onRowClick={(index) => open(games[index])}
  rowClickExcludeKeys={["actions"]}
  rows={games?.map((game) => ({
    name: { content: game.name },
    rating: { content: `${game.rating}%`, sortingValue: game.rating },
    actions: { content: <ActionsMenu game={game} /> },
  }))}
/>;
```

## Rules and gotchas

- The default `columns` layout renders each column as its own flex column, so cells of
  different heights in one row drift apart. When a row's cells must line up (multi-line text,
  lists, chips — the request field diff), pass `layout="rows"`: one CSS grid whose tracks come
  from `columnStyles` as `minmax(minWidth ?? 80px, width ?? 1fr)` (any track size works for
  `width`, e.g. `48px` or `max-content`; other `columnStyles` keys are ignored), each row a
  `display: contents` wrapper with ARIA table roles, cells stretched to the row height with
  content at the top, and a cell's string content wrapping instead of being cut with an
  ellipsis. Header labels never wrap: a header shares its track with the sort arrow and the
  resize handle, and a wrapped "Cover" in a 64px track broke into one letter per line and
  stretched the whole header row.
- A header reserves 24px for the sort arrow and 24px for the resize handle (drawn in the
  bottom-right corner); `isNotResizable` drops the second slot, so a narrow fixed column such as
  a cover keeps room for its label.
  Resizing, hover, skeleton rows, empty state, pagination and the mobile layout work as in `columns`.
- `getRowClassName`'s class lands on each cell, not on a row element (in `rows` the row wrapper
  is `display: contents` and draws nothing), so target one column with a compound selector:
  `.row_off.new { opacity: 0.45 }`.
- `isWithoutSorting` also ignores `initialSortingKey` and hides the mobile sort dropdowns.
- An empty string `content` keeps one line of height (`p:empty { min-height: 1lh }`), so an
  unlabelled actions header and a blank cell stay level with their neighbours. Without it the
  empty `<p>` collapsed, the actions header of Upload tokens rose half its height above the
  others, and in `columns` every cell below a blank one moved up.

- Size columns through `columnStyles` with a `width` and a `minWidth`, so one long column
  cannot squeeze the other headers.
- A row that opens a page is clickable as a whole: pass `onRowClick` instead of the same
  `onClick` on every cell, list interactive columns in `rowClickExcludeKeys`, and stop
  propagation on links inside the row. Do not add an "Open"/"Edit" column; destructive actions
  stay buttons.
- `onRowClick` receives the row's index in the `rows` array you passed, not its visual
  position: the table maps it back through its own sorting, so `rows[index]` is always the
  clicked row. A cell's own `onClick` still fires first. In the mobile layout the card head
  triggers it.
- Pass `sortingValue` for anything that is not a plain string. Sorting goes through
  `compareTableCells` (`shared/utils/table.utils`), shared with `MobileTable`: it compares
  `sortingValue ?? content`, numbers numerically and strings with `localeCompare`, and puts a
  cell without a string or number value (a node `content` and no `sortingValue`) last in both
  orders.
- With `sortingCallback`, the table does not sort locally — the caller must refetch.
- Pass `isLoading` while the rows are being fetched: `rows={undefined}` alone renders the empty
  state, not the skeleton rows.
- **The loader is the table it replaces, not a bar per row.** `isLoading` draws the header row and
  eight rows of one skeleton cell per column, laid out with the same `columnStyles`, the same
  `layout` tracks and the same resized widths as the data — so nothing moves horizontally when the
  rows arrive. **The vertical shape is the consumer's job: pass `skeletonRowHeight` with the height
  its rows actually take** (a game cover row is 72px, a user row 56px, a character portrait row 48px),
  or the table still jumps vertically on swap. The mobile layout is untouched: four 100px cards, as
  `MobileTable` shows them. The separate admin skeleton repeats these heights by hand, so a change
  to a widget's row height or columns has to reach both.
- **A sortable table sets `initialSortingKey` (and `initialSortingOrder` when it is not
  `desc`).** Without it the mobile sort control reads "Select..." and the arrow shows nothing.
  Pick the order the rows already arrive in, so the first render does not reshuffle them. When
  the row order is meaningful on its own (Images: children under their parent), pass
  `isWithoutSorting` instead. A list that has such an order and a few columns the server can sort
  by (Conflicts: queue order, and the AI verdict) marks every other header `isNotSortable`, sorts
  through `sortingCallback`, and passes `onSortingReset` so a third click returns to that order;
  it leaves `initialSortingKey` unset while the list is in its own order.
- **The sort state lives in the table, so a consumer that also sorts from outside (a `SortControl`)
  remounts it with a `key` built from the sort.** `initialSortingKey`/`initialSortingOrder` are read
  on mount only; without the remount the header arrow keeps showing the previous sort. The remount
  also resets resized column widths.
- Over `limit` rows the table pages them itself with the shared `Pagination` (inline, without
  the summary lines); at `limit` or fewer it renders no pager. For a server-paginated list pass
  one page of rows, no more than `limit`, and render `Pagination` beside it, as `ConflictList`
  does — the two pagers never appear together. The former "Show more" `PaginationClient` is gone.
- The mobile layout is chosen from `useStatesStore().isMobile`, set by the app's layout; it
  passes `MobileTable` copies of the row cells with each header's `content` as their `title`,
  and leaves the objects you pass untouched.
- Uses hooks and a zustand store, and has no `"use client"`: import it from a client
  component only.

## Storybook

`Shared/Table`: `Default`, `Paginated`, `ClickableRows`, `RowClick`, `ServerSorting`, `SingleSortableColumn`, `Loading`, `LoadingRowLayout`, `Empty`, `WithoutRows`,
`ZeroAndMissingValues`, `Mobile`, `WithoutSorting`, `DimmedRows`, `ActionsColumn`, `RowLayout`.
