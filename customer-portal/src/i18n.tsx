import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { translate, type Language, type Message } from './messages';

const storageKey = 'fraudbridge-language';
const LanguageContext = createContext<{
  language: Language;
  locale: 'vi-VN' | 'en-US';
  setLanguage: (language: Language) => void;
  t: (message: Message) => string;
} | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, updateLanguage] = useState<Language>(() => {
    try {
      return window.localStorage.getItem(storageKey) === 'en' ? 'en' : 'vi';
    } catch {
      return 'vi';
    }
  });

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  function setLanguage(value: Language) {
    updateLanguage(value);
    try {
      window.localStorage.setItem(storageKey, value);
    } catch {
      // The selection remains available in this tab.
    }
  }

  return (
    <LanguageContext.Provider value={{
      language, locale: language === 'vi' ? 'vi-VN' : 'en-US', setLanguage,
      t: (message) => translate(language, message),
    }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('LanguageProvider is missing.');
  return context;
}
