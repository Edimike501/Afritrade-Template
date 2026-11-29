/* eslint-disable @typescript-eslint/no-require-imports */
const { createConfig } = require("../../jest.config.base");

module.exports = createConfig({
  name: "api",
  rel: "apps/api",
  env: "node",
  extra: {
    testMatch: [
      "<rootDir>/src/**/*.spec.{ts,tsx}",
      "<rootDir>/test/**/*.spec.{ts,tsx}",
      "<rootDir>/prisma/seed/**/*.spec.ts",
    ],
  },
});
