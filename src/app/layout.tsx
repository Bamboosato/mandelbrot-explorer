import type { Metadata } from 'next';
import { Inter, JetBrains_Mono, Noto_Sans_JP } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

const notoSansJp = Noto_Sans_JP({
  subsets: ['latin'],
  variable: '--font-noto-sans-jp',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Fractal Explorer | マンデルブロ & ジュリア集合 ビューア',
  description:
    'WebGLとDouble-Single擬似64bit演算により、マンデルブロ集合とジュリア集合をリアルタイム・ディープズームで探索できるインタラクティブWebアプリ。',
  openGraph: {
    title: 'Fractal Explorer',
    description:
      'マンデルブロ集合とジュリア集合の数学的関係を直感的なタップ・ドラッグ・ディープズームで体験。',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ja"
      className={`${inter.variable} ${jetbrainsMono.variable} ${notoSansJp.variable} dark`}
    >
      <body className="bg-zinc-950 font-sans text-zinc-100 antialiased selection:bg-sky-500/30 selection:text-sky-200">
        {children}
      </body>
    </html>
  );
}
