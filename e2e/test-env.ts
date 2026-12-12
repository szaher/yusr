/**
 * Shared E2E environment.
 *
 * The E2E global setup resets and reseeds the database it points at, so the
 * URL is overridable (E2E_DATABASE_URL) and guarded: the database name must end
 * in "_test". This prevents a run from wiping an unrelated local database that
 * happens to listen on the default port.
 */
const DEFAULT_TEST_DATABASE_URL =
  "postgresql://yusr:yusr@localhost:5432/yusr_test";

export const TEST_DATABASE_URL =
  process.env.E2E_DATABASE_URL || DEFAULT_TEST_DATABASE_URL;

export const E2E_PORT = Number(process.env.E2E_PORT || 3000);
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;

export function assertDisposableTestDatabase(url: string = TEST_DATABASE_URL) {
  const dbName = new URL(url).pathname.replace(/^\//, "");
  if (!dbName.endsWith("_test")) {
    throw new Error(
      `Refusing to run E2E against database "${dbName}": the name must end in "_test" because global setup resets it.`
    );
  }
}
