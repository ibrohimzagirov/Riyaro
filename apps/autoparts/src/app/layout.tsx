import type { Metadata } from 'next';
import './globals.css';
import './hig.css';
export const metadata: Metadata = {
  title: 'NurTech Autoparts | نور تك لقطع الغيار',
  description: 'بحث ومقارنة قطع الغيار — نسخة محلية تجريبية',
  robots: { index: false, follow: false },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ar" dir="rtl" data-scroll-behavior="smooth" suppressHydrationWarning><body>{children}</body></html>;
}
