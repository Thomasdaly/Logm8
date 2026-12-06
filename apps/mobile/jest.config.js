module.exports = {
  preset: 'jest-expo',
  // UI tests render the full controller (rules-engine forecasts); 5 s is too tight with simulators running.
  testTimeout: 20000,
  setupFilesAfterEnv: ['<rootDir>/jest.setup.tsx'],
  testMatch: ['<rootDir>/__tests__/**/*.test.ts?(x)'],
  moduleNameMapper: {
    // @logm8/rules-engine sources import siblings with ".js" suffixes.
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
};
