import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  /* config options here */
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        pathname: '**',
      },
      {
        protocol: 'https',
        hostname: '*.googleusercontent.com', // 今後 lh4, lh5 などが変わっても大丈夫なように
        pathname: '**',
      },
    ],
  },
};

export default nextConfig;
