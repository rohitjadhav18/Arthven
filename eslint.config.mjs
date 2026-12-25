import web from "./frontend/eslint.config.js";
export default [
  ...web,
  {
    files: ["Backend/*.{js,cjs}"],
    languageOptions: {
      sourceType: "commonjs",
      globals: { ...web[0].languageOptions.globals },
    },
    rules: {
      "no-undef": "error",
      "no-unused-vars": ["error", { argsIgnorePattern: "^next$" }],
      "no-unreachable": "error",
    },
  },
];
