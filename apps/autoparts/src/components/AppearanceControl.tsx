'use client';

import { useEffect, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import type { Locale } from '@/lib/i18n';

type Appearance = 'system' | 'light' | 'dark';
const copy = {
  ru: { label: 'Оформление', system: 'Как на устройстве', light: 'Светлое', dark: 'Тёмное' },
  ar: { label: 'المظهر', system: 'حسب الجهاز', light: 'فاتح', dark: 'داكن' },
  en: { label: 'Appearance', system: 'Use device setting', light: 'Light', dark: 'Dark' },
};
const valid = (value: string | null): value is Appearance => value === 'light' || value === 'dark' || value === 'system';

/** A native select keeps keyboard, touch and screen-reader behavior familiar. */
export default function AppearanceControl({ locale }: { locale: Locale }) {
  const [appearance, setAppearance] = useState<Appearance>('system');
  useEffect(() => {
    try {
      const saved = localStorage.getItem('nurtech.appearance');
      if (valid(saved)) {
        setAppearance(saved);
        document.documentElement.dataset.appearance = saved;
      }
    } catch { /* Device preference remains available without storage. */ }
  }, []);
  const change = (value: string) => {
    if (!valid(value)) return;
    setAppearance(value);
    document.documentElement.dataset.appearance = value;
    try { localStorage.setItem('nurtech.appearance', value); } catch { /* Session-only choice. */ }
  };
  const c = copy[locale];
  const Icon = appearance === 'dark' ? Moon : appearance === 'light' ? Sun : Monitor;
  return <label className="appearance-control" title={`${c.label}: ${c[appearance]}`}>
    <Icon size={19} aria-hidden="true" />
    <select aria-label={c.label} value={appearance} onChange={e => change(e.target.value)}>
      <option value="system">{c.system}</option>
      <option value="light">{c.light}</option>
      <option value="dark">{c.dark}</option>
    </select>
  </label>;
}
