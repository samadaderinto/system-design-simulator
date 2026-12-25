import type { ColumnType, SchemaAnalysisResult, TableSchema } from '../shared/extendedTypes';

const COLUMN_BYTES: Readonly<Record<ColumnType, number>> = {
  uuid: 16,
  bigint: 8,
  int: 4,
  varchar: 64,
  text: 512,
  boolean: 1,
  timestamp: 8,
  decimal: 16,
  jsonb: 256,
  blob: 65536,
};

export function analyzeTableSchema(table: TableSchema): SchemaAnalysisResult {
  let rawRowBytes = 24; // tuple header / metadata overhead
  const warnings: string[] = [];

  let hasPrimaryKey = false;
  let hasPartitionKey = false;
  let hasBlob = false;

  for (const col of table.columns) {
    rawRowBytes += COLUMN_BYTES[col.type];
    if (col.isPrimaryKey) hasPrimaryKey = true;
    if (col.isPartitionKey) hasPartitionKey = true;
    if (col.type === 'blob') hasBlob = true;
  }

  if (!hasPrimaryKey) {
    warnings.push(`Table "${table.name}" has no primary key defined.`);
  }
  if (table.engine === 'nosql' && !hasPartitionKey) {
    warnings.push(`NoSQL table "${table.name}" has no partition key; queries will scatter-gather.`);
  }
  if (hasBlob) {
    warnings.push(
      `BLOB column detected in "${table.name}": store large media in Object Storage (S3) and save only the URL/key here.`,
    );
  }

  const indexCount = table.indexes.length;
  const indexOverheadPct = Math.min(200, indexCount * 18);
  const totalBytesPerRow = Math.round(rawRowBytes * (1 + indexOverheadPct / 100));
  const currentStorageGb = Number(
    ((totalBytesPerRow * table.estimatedRows) / 1_000_000_000).toFixed(2),
  );
  const growthMultiplier = Math.pow(1 + Math.max(0, table.annualGrowthPct) / 100, 5);
  const fiveYearStorageGb = Number((currentStorageGb * growthMultiplier).toFixed(2));
  const writeAmplificationFactor = Number((1 + indexCount * 0.35).toFixed(2));

  if (indexCount >= 5) {
    warnings.push(
      `${indexCount} indexes on "${table.name}" cause ${writeAmplificationFactor}x write amplification.`,
    );
  }

  const indexedCols = new Set<string>();
  for (const col of table.columns) {
    if (col.isPrimaryKey || col.isPartitionKey || col.isSortKey) {
      indexedCols.add(col.name.toLowerCase());
    }
  }
  for (const idx of table.indexes) {
    for (const c of idx.columns) {
      indexedCols.add(c.toLowerCase());
    }
  }

  for (const query of table.sampleQueries) {
    const match = /where\s+([a-zA-Z0-9_]+)/i.exec(query);
    const colName = match?.[1]?.toLowerCase();
    if (colName && !indexedCols.has(colName)) {
      warnings.push(`Query filter column "${colName}" has no index (risk of full table scan).`);
    }
  }

  return {
    totalBytesPerRow,
    currentStorageGb,
    fiveYearStorageGb,
    indexOverheadPct,
    writeAmplificationFactor,
    warnings,
  };
}

function sqlType(type: ColumnType): string {
  switch (type) {
    case 'uuid':
      return 'UUID';
    case 'bigint':
      return 'BIGINT';
    case 'int':
      return 'INTEGER';
    case 'varchar':
      return 'VARCHAR(255)';
    case 'text':
      return 'TEXT';
    case 'boolean':
      return 'BOOLEAN';
    case 'timestamp':
      return 'TIMESTAMPTZ';
    case 'decimal':
      return 'NUMERIC(18, 4)';
    case 'jsonb':
      return 'JSONB';
    case 'blob':
      return 'BYTEA';
  }
}

export function generateSqlDdl(tables: readonly TableSchema[]): string {
  return tables
    .map((table) => {
      const colLines = table.columns.map((col) => {
        const parts = [`  ${col.name} ${sqlType(col.type)}`];
        if (!col.nullable) parts.push('NOT NULL');
        if (col.isPrimaryKey) parts.push('PRIMARY KEY');
        if (col.referencesTable) parts.push(`REFERENCES ${col.referencesTable}(id)`);
        return parts.join(' ');
      });
      if (table.softDelete) {
        colLines.push('  deleted_at TIMESTAMPTZ');
      }
      const createStmt = `CREATE TABLE ${table.name} (\n${colLines.join(',\n')}\n);`;
      const idxStmts = table.indexes.map((idx) => {
        const unique = idx.unique ? 'UNIQUE ' : '';
        return `CREATE ${unique}INDEX ${idx.name} ON ${table.name} USING ${idx.type} (${idx.columns.join(', ')});`;
      });
      return [createStmt, ...idxStmts].join('\n');
    })
    .join('\n\n');
}

export function generateNoSqlSchemaJson(tables: readonly TableSchema[]): string {
  const payload = tables.map((table) => ({
    tableName: table.name,
    multiTenant: table.multiTenant,
    partitionKey: table.columns.find((c) => c.isPartitionKey)?.name ?? null,
    sortKey: table.columns.find((c) => c.isSortKey)?.name ?? null,
    attributes: table.columns.map((c) => ({
      name: c.name,
      type: c.type,
      required: !c.nullable,
    })),
    secondaryIndexes: table.indexes.map((idx) => ({
      name: idx.name,
      type: idx.type,
      keys: idx.columns,
    })),
  }));
  return JSON.stringify(payload, null, 2);
}
