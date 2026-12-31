/**
 * A small transactional store in the memory of the phone.
 *
 * Rows are never changed in place: `put` replaces the whole row, so undoing a transaction is putting
 * the old rows back. The sample data (`base`) is made again from the calendar at every start and is
 * never saved; what is saved is only the difference: rows a person added, changed or removed.
 * That keeps the file small enough to be written after every change, in one piece.
 */
import type { Row, TableName, Tables } from './schema';
import { TABLES } from './schema';

/** Where the demo lives between starts. `storage` from `feel/bridge` fits. */
export interface DemoStorage {
  get(key: string): string | null | Promise<string | null>;
  set(key: string, value: string | null): void | Promise<unknown>;
}

export type BaseRows = { [T in TableName]?: Tables[T][] };
/** `null` = a sample row that was removed. */
export type Overlay = { [T in TableName]?: Record<string, Tables[T] | null> };

type AnyRow = Row & Record<string, unknown>;
interface Table {
  base: Map<string, AnyRow>;
  rows: Map<string, AnyRow>;
  changed: Set<string>;
  /** field → value → rows, built when first asked for. */
  index: Map<string, Map<unknown, AnyRow[]>>;
}
type Undo = { table: Table; id: string; before: AnyRow | undefined; wasChanged: boolean };

const NONE: readonly never[] = [];

export class Store {
  private readonly tables = new Map<TableName, Table>();
  private journal: Undo[] = [];
  private touched = new Set<TableName>();

  constructor(base: BaseRows, overlay: Overlay = {}) {
    this.rebase(base, overlay);
  }

  /** Puts new sample data under the changes of the person. */
  rebase(base: BaseRows, overlay: Overlay = this.overlay()): void {
    for (const name of TABLES) {
      const rows = new Map<string, AnyRow>();
      for (const row of base[name] ?? NONE) {
        if (rows.has(row.id)) throw new Error(`sample data: ${name} has two rows ${row.id}`);
        rows.set(row.id, row as unknown as AnyRow);
      }
      const table: Table = { base: rows, rows: new Map(rows), changed: new Set(), index: new Map() };
      for (const [id, row] of Object.entries(overlay[name] ?? {})) {
        if (row === null) table.rows.delete(id);
        else table.rows.set(id, row as unknown as AnyRow);
        if (row !== null || table.base.has(id)) table.changed.add(id);
      }
      this.tables.set(name, table);
    }
  }

  /** More sample data, put under the changes of the person without making the rest again. */
  extend(base: BaseRows): void {
    for (const name of TABLES) {
      const some = base[name] ?? NONE;
      if (!some.length) continue;
      const table = this.table(name);
      for (const row of some) {
        if (table.base.has(row.id)) throw new Error(`sample data: ${name} has two rows ${row.id}`);
        table.base.set(row.id, row as unknown as AnyRow);
        if (!table.changed.has(row.id)) table.rows.set(row.id, row as unknown as AnyRow);
      }
      table.index.clear();
    }
  }

  private table(name: TableName): Table {
    const table = this.tables.get(name);
    if (!table) throw new Error(`no table ${name}`);
    return table;
  }

  get<T extends TableName>(name: T, id: string): Tables[T] | undefined {
    return this.table(name).rows.get(id) as Tables[T] | undefined;
  }

  all<T extends TableName>(name: T): Tables[T][] {
    return [...this.table(name).rows.values()] as unknown as Tables[T][];
  }

  /** Rows whose field equals the value, in the order they were added. */
  by<T extends TableName, F extends keyof Tables[T] & string>(name: T, field: F, value: Tables[T][F]): readonly Tables[T][] {
    const table = this.table(name);
    let index = table.index.get(field);
    if (!index) {
      index = new Map();
      for (const row of table.rows.values()) {
        const list = index.get(row[field]);
        if (list) list.push(row);
        else index.set(row[field], [row]);
      }
      table.index.set(field, index);
    }
    return (index.get(value) ?? NONE) as unknown as readonly Tables[T][];
  }

  put<T extends TableName>(name: T, row: Tables[T]): Tables[T] {
    this.write(name, row.id, row as unknown as AnyRow);
    return row;
  }

  /** Changes some fields. The row has to exist. */
  patch<T extends TableName>(name: T, id: string, change: Partial<Tables[T]>): Tables[T] {
    const row = this.get(name, id);
    if (!row) throw new Error(`no row ${name}/${id}`);
    return this.put(name, { ...row, ...change });
  }

  remove(name: TableName, id: string): void {
    if (this.table(name).rows.has(id)) this.write(name, id, undefined);
  }

  private write(name: TableName, id: string, row: AnyRow | undefined): void {
    const table = this.table(name);
    this.journal.push({ table, id, before: table.rows.get(id), wasChanged: table.changed.has(id) });
    if (row) table.rows.set(id, row);
    else table.rows.delete(id);
    if (row || table.base.has(id)) table.changed.add(id);
    else table.changed.delete(id);
    table.index.clear();
    this.touched.add(name);
  }

  get dirty(): boolean {
    return this.journal.length > 0;
  }

  /** Forgets how to undo and says which tables changed. */
  commit(): Set<TableName> {
    const touched = this.touched;
    this.journal = [];
    this.touched = new Set();
    return touched;
  }

  rollback(): void {
    for (const { table, id, before, wasChanged } of this.journal.reverse()) {
      if (before) table.rows.set(id, before);
      else table.rows.delete(id);
      if (wasChanged) table.changed.add(id);
      else table.changed.delete(id);
      table.index.clear();
    }
    this.commit();
  }

  /** Everything that differs from the sample data. */
  overlay(): Overlay {
    const overlay: Partial<Record<TableName, Record<string, AnyRow | null>>> = {};
    for (const [name, table] of this.tables) {
      if (!table.changed.size) continue;
      const rows: Record<string, AnyRow | null> = {};
      for (const id of table.changed) rows[id] = table.rows.get(id) ?? null;
      overlay[name] = rows;
    }
    return overlay as Overlay;
  }
}
