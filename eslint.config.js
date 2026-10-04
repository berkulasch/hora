// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    // supabase/functions are Deno edge functions (npm: specifiers), and
    // .expo holds generated router types — neither belongs to the app lint.
    ignores: ["dist/*", ".expo/**", "supabase/functions/**"],
  }
]);
