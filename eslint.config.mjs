import js from "@eslint/js";
import globals from "globals";

const staticRoot = "backend/src/main/resources/static";
// Classic scripts share these bindings from life-core.js. Only consumers get
// these names; independent privacy/install scripts and the worker do not.
const shared = Object.fromEntries([
  "Life", "$", "uid", "iso", "parseDay", "addDays", "monday", "weekOf", "today",
  "language", "t", "msg", "tr", "locale", "fmtDay", "fmtTime", "money", "moneyC",
  "h", "guardedSubmit", "btn", "card", "head", "muted", "bar", "pct", "check",
  "select", "input", "closeDialog", "prepareDialog", "showDialog", "dialogHead",
  "labelled", "formValues", "adder", "editor", "CATEGORIES", "categoryLabel", "SPEND",
  "step", "blank", "normalise", "sample", "readDay", "writeDay", "dayScore", "api", "store"
].map(name => [name, "readonly"]));
shared.token = "writable";

export default [
  {
    files: [`${staticRoot}/**/*.js`],
    ...js.configs.recommended,
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "script",
      globals: globals.browser
    },
    linterOptions: {
      reportUnusedDisableDirectives: "error",
      reportUnusedInlineConfigs: "error"
    }
  },
  {
    files: [
      "life-views.js", "portfolio-views.js", "study-views.js", "vault.js",
      "access.js", "account-deletion.js", "life-app.js"
    ].map(name => `${staticRoot}/${name}`),
    languageOptions: { globals: shared }
  },
  {
    files: [`${staticRoot}/portfolio-worker.js`],
    // Service workers have their own globals, not Window/DOM globals.
    languageOptions: {
      globals: {
        ...Object.fromEntries(Object.keys(globals.browser).map(name => [name, "off"])),
        ...globals.serviceworker
      }
    }
  }
];
