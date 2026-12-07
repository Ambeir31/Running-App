// Reads app.json and adds the web base path (e.g. EXPO_BASE_URL=/running-app for GitHub Pages).
module.exports = ({ config }) => ({
  ...config,
  experiments: { ...(config.experiments ?? {}), ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}) },
});
