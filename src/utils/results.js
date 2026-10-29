/**
 * Immutable result construction shared by validator, processor, reporter, and
 * pipeline components. Returned objects (including nested arrays/objects) are
 * frozen so consumers cannot silently mutate intermediate results.
 */

function deepFreeze(value, seen = new Set()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const key of Object.keys(value)) {
    deepFreeze(value[key], seen);
  }
  return Object.freeze(value);
}

function cloneData(value, seen = new Map()) {
  if (Array.isArray(value)) {
    if (seen.has(value)) return seen.get(value);
    const copy = [];
    seen.set(value, copy);
    for (const item of value) copy.push(cloneData(item, seen));
    return copy;
  }
  if (value !== null && typeof value === 'object') {
    if (seen.has(value)) return seen.get(value);
    const copy = {};
    seen.set(value, copy);
    for (const key of Object.keys(value)) copy[key] = cloneData(value[key], seen);
    return copy;
  }
  return value;
}

/** Return a deeply frozen copy of a plain object or array. */
export function immutable(data) {
  return deepFreeze(cloneData(data));
}

/** Immutable success result with a stable `ok: true` discriminant. */
export function successResult(data = {}) {
  return immutable({ ok: true, ...data });
}

/** Immutable failure result with a stable `ok: false` discriminant. */
export function failureResult(error, extra = {}) {
  return immutable({ ok: false, error, ...extra });
}

/** Build a single immutable issue descriptor used across validation and verification. */
export function issue(code, message, details = {}) {
  return immutable({ code, message, ...details });
}
