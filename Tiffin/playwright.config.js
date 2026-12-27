module.exports = {
  testDir: "e2e",
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: "http://localhost:3000",
    launchOptions: { executablePath: process.env.CHROME_BIN || undefined },
  },
};
