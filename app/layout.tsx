import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Task Agent',
  description: 'AIで自然言語タスクを自動解析',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja">
      <body className="antialiased font-sans"> {children}</body>
    </html>
  );
}
