/** @type {import('next').NextConfig} */

const nextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: [],
  agentRules: false, // Stop `next dev` from generating AGENTS.md
  turbopack: {},
  
  async rewrites() {
    return [
      // Roster page pretty tab paths → same page with a tab query (your current code already reads it)
      {
        source: '/rosters/:id/:tab(operatives|equipment|ploys|ops|gallery|battles)',
        destination: '/rosters/:id?tab=:tab',
      },
      
      // Killteam page pretty tab paths
      {
        source: '/killteams/:id/:tab(operatives|composition|equipment|ploys|tacops|rosters|stats)',
        destination: '/killteams/:id?tab=:tab'
      },
    
    ]
  },
}

module.exports = nextConfig
