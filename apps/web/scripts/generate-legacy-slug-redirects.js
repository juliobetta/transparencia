const fs = require("node:fs");
const {
  generateLegacySlugPairs,
  REDIRECTS_JSON_PATH,
} = require("../lib/legacy-slug-redirects");

const pairs = generateLegacySlugPairs();
fs.writeFileSync(REDIRECTS_JSON_PATH, `${JSON.stringify(pairs, null, 2)}\n`);
