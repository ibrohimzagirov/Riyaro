import type { Metadata, Viewport } from 'next';
import './globals.css';
import './hig.css';
import './app-frame.css';
import './controls.css';
import './audit-layout.css';
import './chat-layout.css';
import './order-sheet.css';
export const metadata: Metadata = {
  title: 'Ghiyaro | غيارو — قطع غيار السيارات',
  description: 'بحث ومقارنة قطع الغيار — نسخة محلية تجريبية',
  applicationName: 'Ghiyaro',
  appleWebApp: { capable: true, title: 'Ghiyaro', statusBarStyle: 'default' },
  icons: { apple: '/app-icons/ghiyaro-apple-touch-icon.png' },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { width:'device-width', initialScale:1, viewportFit:'cover', themeColor:[{media:'(prefers-color-scheme: light)',color:'#f5f6f7'},{media:'(prefers-color-scheme: dark)',color:'#121715'}] };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ar" dir="rtl" data-scroll-behavior="smooth" suppressHydrationWarning><body>{children}</body></html>;
}
