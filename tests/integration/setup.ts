const url = process.env.INTEGRATION_DATABASE_URL;

if (!url) {
  throw new Error(
    "INTEGRATION_DATABASE_URL is required (a disposable database whose name ends in _test)."
  );
}

const dbName = new URL(url).pathname.replace(/^\//, "");
if (!dbName.endsWith("_test")) {
  throw new Error(
    `Refusing to run integration tests against "${dbName}": the name must end in "_test".`
  );
}

process.env.DATABASE_URL = url;
process.env.AUTH_SECRET ||= "integration-test-secret";
