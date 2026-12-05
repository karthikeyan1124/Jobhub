import React from 'react';
import { useTranslation } from 'react-i18next';

const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'ta', label: 'தமிழ்' },
  { code: 'hi', label: 'हिन्दी' },
];

export default function LanguageSwitcher({ user }) {
  const { i18n } = useTranslation();

  // Strict Admin Rule: completely hide LanguageSwitcher for ADMIN or /admin routes
  const isAdminRoute = typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');
  if (user?.role === 'ADMIN' || isAdminRoute) {
    return null;
  }

  const currentLang = (i18n.resolvedLanguage || i18n.language || 'en').slice(0, 2);

  return (
    <div
      role="group"
      aria-label="Language switcher"
      className="inline-flex items-center rounded-full border border-slate-700 bg-slate-900/90 p-0.5 text-[11px] font-semibold shrink-0"
    >
      {LANGUAGES.map((lang) => {
        const active = currentLang === lang.code;
        return (
          <button
            key={lang.code}
            type="button"
            onClick={() => {
              i18n.changeLanguage(lang.code);
              try {
                localStorage.setItem('i18nextLng', lang.code);
                localStorage.setItem('newgen_lang', lang.code);
              } catch {}
            }}
            className={`px-2.5 py-1 rounded-full transition whitespace-nowrap ${
              active
                ? 'bg-emerald-500 text-slate-950 font-bold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            {lang.label}
          </button>
        );
      })}
    </div>
  );
}
