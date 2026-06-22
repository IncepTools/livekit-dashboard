/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  output: 'standalone',
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ['sequelize', 'sqlite3', 'pg', 'pg-hstore'],
}

export default nextConfig
