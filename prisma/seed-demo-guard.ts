export function assertDemoSeedAllowed(nodeEnv = process.env.NODE_ENV) {
  if (nodeEnv === "production") {
    throw new Error("Demo seeding is disabled in production.");
  }
}
