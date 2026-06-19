const { parse: parseCsv } = require('csv-parse/sync');
const XLSX = require('xlsx');

/** Maximum data rows (excluding header) per upload */
const MAX_ROWS = 2000;

const HEADER_SYNONYMS = {
  name: ['name', 'medicine_name', 'medicinename', 'medicine name', 'product_name', 'productname', 'product', 'drug', 'item', 'medicine'],
  genericName: ['genericname', 'generic_name', 'generic', 'salt', 'activeingredient'],
  manufacturer: ['manufacturer', 'mfr', 'company', 'maker', 'brand_owner', 'brandowner'],
  category: ['category', 'form', 'type', 'dosage_form', 'dosageform'],
  price: ['price', 'mrp', 'sale_price', 'saleprice', 'cost', 'unit_price', 'unitprice', 'rs', 'pkr'],
  quantity: ['quantity', 'qty', 'stock', 'available', 'units', 'count', 'in_stock', 'instock'],
  unit: ['unit', 'uom', 'pack_unit', 'packunit'],
  expiryDate: ['expirydate', 'expiry_date', 'expiry', 'exp_date', 'expdate', 'expiration', 'expiration_date', 'exp', 'best_before', 'bestbefore'],
  batchNumber: ['batchnumber', 'batch_number', 'batch', 'lot', 'lot_number', 'lotnumber'],
  description: ['description', 'notes', 'note', 'indication', 'remarks'],
};

function normalizeHeaderKey(raw) {
  if (raw == null) return '';
  return String(raw)
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_]/g, '');
}

function buildSynonymReverseMap() {
  const rev = new Map();
  for (const [canonical, list] of Object.entries(HEADER_SYNONYMS)) {
    rev.set(canonical, canonical);
    for (const s of list) {
      rev.set(normalizeHeaderKey(s), canonical);
    }
  }
  return rev;
}

const SYNONYM_TO_FIELD = buildSynonymReverseMap();

/** Map canonical field → original column key in file (first row / CSV headers). */
function mapHeadersFromKeys(columnKeys) {
  const mapping = {};
  if (!columnKeys || !columnKeys.length) return mapping;
  for (const rawKey of columnKeys) {
    const nk = normalizeHeaderKey(rawKey);
    if (!nk) continue;
    const field = SYNONYM_TO_FIELD.get(nk);
    if (field) mapping[field] = rawKey;
  }
  return mapping;
}

function stripCurrency(s) {
  if (s == null) return '';
  return String(s)
    .replace(/^\s*Rs\.?\s*/i, '')
    .replace(/^\s*PKR\s*/i, '')
    .replace(/,/g, '')
    .trim();
}

function parseNumberLoose(val, { asInt = false } = {}) {
  if (val == null || val === '') return NaN;
  if (typeof val === 'number' && Number.isFinite(val)) return asInt ? Math.trunc(val) : val;
  const s = stripCurrency(val);
  if (s === '') return NaN;
  const n = asInt ? parseInt(s, 10) : parseFloat(s);
  return Number.isFinite(n) ? n : NaN;
}

/** Excel serial date → UTC midnight JS Date (expiry is date-only in practice) */
function fromExcelSerial(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return null;
  // Excel (Windows) epoch: 1899-12-30
  const epoch = Date.UTC(1899, 11, 30);
  const ms = epoch + Math.round(n * 86400000);
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

function parseExpiryValue(val, fieldHintExpiry = false) {
  if (val == null || val === '') return { date: null, error: 'expiryDate is required.' };
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return { date: new Date(Date.UTC(val.getFullYear(), val.getMonth(), val.getDate())), error: null };
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    // Excel serial for dates usually 30000–60000 for years ~1995–2070
    if (fieldHintExpiry && val > 2000 && val < 80000) {
      const d = fromExcelSerial(val);
      if (d) return { date: d, error: null };
    }
    return { date: null, error: 'Unrecognised numeric expiry value.' };
  }

  const s = String(val).trim();
  if (!s) return { date: null, error: 'expiryDate is required.' };

  // ISO yyyy-mm-dd
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) {
    const y = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10) - 1;
    const day = parseInt(m[3], 10);
    const d = new Date(Date.UTC(y, mo, day));
    return Number.isNaN(d.getTime()) ? { date: null, error: 'Invalid expiry date.' } : { date: d, error: null };
  }

  // dd/mm/yyyy or dd-mm-yyyy
  m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m) {
    let a = parseInt(m[1], 10);
    let b = parseInt(m[2], 10);
    const y = parseInt(m[3], 10);
    let day; let month;
    if (a > 12) {
      day = a; month = b - 1;
    } else if (b > 12) {
      day = b; month = a - 1;
    } else {
      // Ambiguous — assume day/month (common in PK)
      day = a; month = b - 1;
    }
    const d = new Date(Date.UTC(y, month, day));
    return Number.isNaN(d.getTime()) ? { date: null, error: 'Invalid expiry date.' } : { date: d, error: null };
  }

  const tryNative = new Date(s);
  if (!Number.isNaN(tryNative.getTime())) {
    return {
      date: new Date(Date.UTC(tryNative.getFullYear(), tryNative.getMonth(), tryNative.getDate())),
      error: null,
    };
  }

  return { date: null, error: 'Could not parse expiry date. Use YYYY-MM-DD or DD/MM/YYYY.' };
}

function rowToObject(headerMapping, rawRow) {
  const o = {};
  for (const field of Object.keys(HEADER_SYNONYMS)) {
    const srcKey = headerMapping[field];
    if (srcKey && Object.prototype.hasOwnProperty.call(rawRow, srcKey)) {
      o[field] = rawRow[srcKey];
    } else {
      o[field] = '';
    }
  }
  return o;
}

function parseFileToRows(buffer, originalname) {
  const ext = (originalname.split('.').pop() || '').toLowerCase();
  if (ext === 'csv') {
    let text = buffer.toString('utf8');
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const records = parseCsv(text, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: true,
      relax_quotes: true,
    });
    return records;
  }

  if (ext === 'xlsx' || ext === 'xls') {
    const wb = XLSX.read(buffer, { type: 'buffer', cellDates: true, dense: false });
    const sheetName = wb.SheetNames[0];
    if (!sheetName) return [];
    const sheet = wb.Sheets[sheetName];
    return XLSX.utils.sheet_to_json(sheet, { defval: '', raw: true, blankrows: false });
  }

  throw new Error('Unsupported file type.');
}

function validateAndBuildDoc(raw, pharmacyId) {
  const name = raw.name != null ? String(raw.name).trim() : '';
  if (!name) return { doc: null, error: 'Medicine name is empty.' };

  const price = parseNumberLoose(raw.price, { asInt: false });
  if (!Number.isFinite(price) || price < 0) return { doc: null, error: 'price must be a number ≥ 0.' };

  const qRaw = parseNumberLoose(raw.quantity, { asInt: false });
  if (!Number.isFinite(qRaw) || qRaw < 0) return { doc: null, error: 'quantity must be a number ≥ 0.' };
  if (Math.abs(qRaw - Math.round(qRaw)) > 1e-9) return { doc: null, error: 'quantity must be a whole number (no decimals).' };
  const quantity = Math.round(qRaw);

  const { date: expiryDate, error: expErr } = parseExpiryValue(raw.expiryDate, true);
  if (expErr || !expiryDate) return { doc: null, error: expErr || 'Invalid expiry date.' };

  const unit = raw.unit != null && String(raw.unit).trim() ? String(raw.unit).trim() : 'tablets';

  return {
    doc: {
      pharmacyId,
      name,
      genericName: raw.genericName != null ? String(raw.genericName).trim() : '',
      manufacturer: raw.manufacturer != null ? String(raw.manufacturer).trim() : '',
      category: raw.category != null ? String(raw.category).trim() : '',
      price,
      quantity,
      unit,
      expiryDate,
      batchNumber: raw.batchNumber != null ? String(raw.batchNumber).trim() : '',
      description: raw.description != null ? String(raw.description).trim() : '',
      imageUrl: '',
    },
    error: null,
  };
}

/**
 * Parse CSV or Excel buffer into HostedInventory-ready documents.
 * @returns {{ rowsAnalysed: number, toInsert: object[], rowErrors: { row: number, message: string }[], fatal?: string, emptyRowsSkipped: number }}
 */
function buildImportPayload(buffer, originalname, pharmacyId) {
  let rawRows;
  try {
    rawRows = parseFileToRows(buffer, originalname);
  } catch (e) {
    return {
      rowsAnalysed: 0,
      toInsert: [],
      rowErrors: [],
      emptyRowsSkipped: 0,
      fatal: e.message || 'Failed to read file.',
    };
  }

  if (!rawRows.length) {
    return {
      rowsAnalysed: 0,
      toInsert: [],
      rowErrors: [],
      emptyRowsSkipped: 0,
      fatal: 'No data rows found. Add a header row and at least one medicine row.',
    };
  }

  const columnKeys = Object.keys(rawRows[0]);
  const headerMapping = mapHeadersFromKeys(columnKeys);
  if (!headerMapping.name) {
    return {
      rowsAnalysed: 0,
      toInsert: [],
      rowErrors: [],
      emptyRowsSkipped: 0,
      fatal: 'Missing required column: name (accepted headers include: name, medicine_name, product, drug).',
    };
  }

  if (rawRows.length > MAX_ROWS) {
    return {
      rowsAnalysed: rawRows.length,
      toInsert: [],
      rowErrors: [],
      emptyRowsSkipped: 0,
      fatal: `Too many rows (${rawRows.length}). Maximum per file is ${MAX_ROWS}. Split into multiple files.`,
    };
  }

  const toInsert = [];
  const rowErrors = [];
  let emptyRowsSkipped = 0;
  // Spreadsheet row # = idx + 2 (row 1 = headers)
  rawRows.forEach((rawRow, idx) => {
    const rowNum = idx + 2;
    const mapped = rowToObject(headerMapping, rawRow);
    const nameEmpty = mapped.name == null || String(mapped.name).trim() === '';
    if (nameEmpty) {
      const rowHasAnyValue = Object.values(rawRow).some(v => v != null && String(v).trim() !== '');
      if (rowHasAnyValue) {
        rowErrors.push({ row: rowNum, message: 'Medicine name is missing (required column "name").' });
      } else {
        emptyRowsSkipped += 1;
      }
      return;
    }
    const { doc, error } = validateAndBuildDoc(mapped, pharmacyId);
    if (error) rowErrors.push({ row: rowNum, message: error });
    else toInsert.push(doc);
  });

  return { rowsAnalysed: rawRows.length, toInsert, rowErrors, emptyRowsSkipped, fatal: null };
}

function normMatch(s) {
  return String(s || '').trim().toLowerCase();
}

/** Dedupe key within a single file: batch wins over name when batch is present. */
function importRowKey(doc) {
  const batch = normMatch(doc.batchNumber);
  if (batch) return `batch:${batch}`;
  return `name:${normMatch(doc.name)}`;
}

/** Merge duplicate rows in the same upload (sum quantities). */
function mergeImportRows(docs) {
  const byKey = new Map();
  for (const doc of docs) {
    const key = importRowKey(doc);
    const prev = byKey.get(key);
    if (prev) prev.quantity += doc.quantity;
    else byKey.set(key, { ...doc });
  }
  return [...byKey.values()];
}

/**
 * Find existing inventory row for this pharmacy.
 * Batch number match when the import row has a batch; otherwise match by medicine name.
 */
function findExistingRecord(doc, existingList) {
  const batchNorm = normMatch(doc.batchNumber);
  if (batchNorm) {
    return existingList.find((e) => normMatch(e.batchNumber) === batchNorm) || null;
  }
  const nameNorm = normMatch(doc.name);
  const matches = existingList.filter((e) => normMatch(e.name) === nameNorm);
  if (!matches.length) return null;
  return matches.find((e) => !normMatch(e.batchNumber)) || matches[0];
}

/**
 * @param {Buffer} buffer
 * @param {string} originalname
 * @param {import('mongoose').Types.ObjectId} pharmacyId
 * @param {{ strict?: boolean }} options
 */
async function importInventoryFromFile(buffer, originalname, pharmacyId, options = {}) {
  const HostedInventory = require('../models/HostedInventory');
  const { strict = false } = options;

  const built = buildImportPayload(buffer, originalname, pharmacyId);
  let { rowsAnalysed, toInsert, rowErrors, emptyRowsSkipped, fatal } = built;
  rowErrors = [...rowErrors];

  if (fatal) {
    return { success: false, imported: 0, rowsAnalysed, rowErrors, emptyRowsSkipped, message: fatal };
  }

  if (strict && rowErrors.length > 0) {
    return {
      success: false,
      imported: 0,
      rowsAnalysed,
      rowErrors,
      emptyRowsSkipped,
      message: 'Strict mode: fix all row errors before importing. No rows were saved.',
    };
  }

  if (toInsert.length === 0) {
    return {
      success: false,
      imported: 0,
      rowsAnalysed,
      rowErrors,
      emptyRowsSkipped,
      message: rowErrors.length
        ? 'No valid rows to import.'
        : 'No data rows with a medicine name were found.',
    };
  }

  toInsert = mergeImportRows(toInsert);

  const existingList = await HostedInventory.find({ pharmacyId }).lean();
  const bulkOps = [];
  let created = 0;
  let updated = 0;

  for (const doc of toInsert) {
    const match = findExistingRecord(doc, existingList);
    if (match) {
      bulkOps.push({
        updateOne: {
          filter: { _id: match._id, pharmacyId },
          update: { $inc: { quantity: doc.quantity } },
        },
      });
      match.quantity = (match.quantity || 0) + doc.quantity;
      updated += 1;
    } else {
      bulkOps.push({ insertOne: { document: doc } });
      existingList.push({ ...doc, quantity: doc.quantity });
      created += 1;
    }
  }

  if (bulkOps.length) {
    await HostedInventory.bulkWrite(bulkOps, { ordered: false });
  }

  const imported = created + updated;
  const parts = [];
  if (created) parts.push(`${created} added`);
  if (updated) parts.push(`${updated} stock updated`);
  const summary = parts.length ? parts.join(', ') : `${imported} medicine${imported === 1 ? '' : 's'}`;

  return {
    success: imported > 0,
    imported,
    created,
    updated,
    rowsAnalysed,
    rowErrors,
    emptyRowsSkipped,
    message:
      rowErrors.length === 0
        ? `Successfully imported: ${summary}.`
        : `Imported: ${summary}; ${rowErrors.length} row(s) reported issues.`,
  };
}

module.exports = {
  importInventoryFromFile,
  MAX_ROWS,
};
