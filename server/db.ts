export interface SqlDb {
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  run(sql: string, params?: unknown[]): Promise<void>;
  exec(sql: string): Promise<void>;
}

export interface D1Like {
  prepare(sql: string): {
    bind(...values: unknown[]): {
      all<T>(): Promise<{ results?: T[] }>;
      first<T>(): Promise<T | null>;
      run(): Promise<unknown>;
    };
  };
}

function nullify(params: unknown[] = []): unknown[] {
  return params.map((value) => (value === undefined ? null : value));
}

export function d1Adapter(d1: D1Like): SqlDb {
  const statement = (sql: string, params?: unknown[]) => d1.prepare(sql).bind(...nullify(params));
  return {
    all: async (sql, params) => {
      const result = await statement(sql, params).all();
      return (result.results || []) as never[];
    },
    get: async (sql, params) => {
      const row = await statement(sql, params).first();
      return (row ?? undefined) as never;
    },
    run: async (sql, params) => {
      await statement(sql, params).run();
    },
    exec: async (sql) => {
      await d1.prepare(sql).bind().run();
    },
  };
}
