const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: [
      'dist/*',
      '_legacy_capacitor/*',
      'stitch_scrapio_web_app_ui (3)/*',
      'supabase/functions/*',
    ],
  },
]);
