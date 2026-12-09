declare module "node:sqlite" {
  export type SQLInputValue = null | number | bigint | string | Uint8Array;
  export type SQLOutputValue = null | number | bigint | string | Uint8Array;

  export interface DatabaseSyncOptions {
    open?: boolean;
    readOnly?: boolean;
    enableForeignKeyConstraints?: boolean;
    enableDoubleQuotedStringLiterals?: boolean;
    allowExtension?: boolean;
    timeout?: number;
  }

  export interface StatementResultingChanges {
    lastInsertRowid: number | bigint;
    changes: number | bigint;
  }

  export interface StatementColumnMetadata {
    column: string | null;
    database: string | null;
    name: string;
    table: string | null;
    type: string | null;
  }

  export class StatementSync {
    all<T = Record<string, SQLOutputValue>>(...params: SQLInputValue[]): T[];
    get<T = Record<string, SQLOutputValue>>(
      ...params: SQLInputValue[]
    ): T | undefined;
    run(...params: SQLInputValue[]): StatementResultingChanges;
    iterate<T = Record<string, SQLOutputValue>>(
      ...params: SQLInputValue[]
    ): IterableIterator<T>;
    columns(): StatementColumnMetadata[];
    setAllowBareNamedParameters(enabled: boolean): void;
    setAllowUnknownNamedParameters(enabled: boolean): void;
    setReadBigInts(enabled: boolean): void;
    setReturnArrays(enabled: boolean): void;
  }

  export class DatabaseSync {
    constructor(location: string, options?: DatabaseSyncOptions);
    open(): void;
    close(): void;
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    location(dbName?: string): string | null;
    enableLoadExtension(allow: boolean): void;
    enableDefensive(active: boolean): void;
    loadExtension(path: string): void;
  }
}
