/**
 * Explicit entrypoint contract: all CLI/workflow operations are exposed here.
 * Downstream consumers should import from src/interfaces/public.js or
 * src/entrypoints/index.js rather than reaching into src/core/.
 */
export { parseArgs as parseInventoryArgs, runInventory } from './inventory.js';
export { parseArgs as parseVerifyArgs, runVerify } from './verify.js';
