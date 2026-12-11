// Tests run in a fixed time zone so local-time logic (agenda) gives the same result everywhere.
process.env.TZ = 'Europe/Brussels';
module.exports = { preset: 'ts-jest', testEnvironment: 'node', roots: ['<rootDir>/src', '<rootDir>/server'] };
