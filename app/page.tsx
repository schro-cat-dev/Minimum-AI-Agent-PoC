'use client';
import { SessionProvider } from 'next-auth/react';
import { TaskAgentContent } from './TaskAgentContent';

export default function Home() {
  return (
    <SessionProvider
      basePath="/api/auth"
      baseUrl="http://localhost:3000"
      refetchInterval={5 * 60} // 5分自動更新
      refetchOnWindowFocus={true} // フォーカス時更新
    >
      <TaskAgentContent />
    </SessionProvider>
  );
}
