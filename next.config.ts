import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image.
  output: 'standalone',
  // The token-in-URL MCP endpoint carries a secret in its path. Never write it to the dev request log.
  logging: { incomingRequests: { ignore: [/\/api\/mcp\/t\//] } },
  // Every page reads live Postgres state, so the app renders dynamically; Cache Components is off.
  turbopack: {
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
  },
}

export default nextConfig
