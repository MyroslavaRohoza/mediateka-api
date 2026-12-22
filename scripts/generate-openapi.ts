import { writeFileSync } from "node:fs";
import { app } from "../src/app.ts";
import { OPENAPI_FILE } from "../src/docs/docs.router.ts";
import { renderOpenApiYaml } from "../src/docs/openapi.ts";

writeFileSync(OPENAPI_FILE, renderOpenApiYaml(app));
console.log(`Wrote ${OPENAPI_FILE}`);
