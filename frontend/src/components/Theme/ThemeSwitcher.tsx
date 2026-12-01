import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTheme } from 'next-themes';
import { motion, AnimatePresence } from 'motion/react';
import type { Theme } from './type';

const THEMES: Theme[] = [
  'calm-day',
  'light',
  'dark',
  'Dark-Purple',
  'custom',
  'cupcake',
  'bumblebee',
  'emerald',
  'corporate',
  'synthwave',
  'retro',
  'cyberpunk',
  'valentine',
  'halloween',
  'garden',
  'forest',
  'aqua',
  'lofi',
  'pastel',
  'fantasy',
  'wireframe',
  'black',
  'luxury',
  'dracula',
  'cmyk',
  'autumn',
  'business',
  'acid',
  'lemonade',
  'night',
  'coffee',
  'winter',
  'dim',
  'nord',
  'sunset',
  'caramellatte',
  'abyss',
  'silk',
];

const ThemeSwitcher = () => {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  const modal = (
    <AnimatePresence>
      {isOpen && (
        <motion.dialog
          key="theme-modal"
          className="font-Bangers modal modal-open z-[99]"
          onClick={() => setIsOpen(false)}
          aria-modal="true"
          aria-label="Theme selector"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ type: 'spring', damping: 18, stiffness: 220 }}
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            className="modal-box max-w-3xl bg-base-100 shadow-lg max-h-[82vh] overflow-y-auto"
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 15, opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-2xl font-semibold">Select Theme</h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm btn-circle"
                onClick={() => setIsOpen(false)}
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 font-sans">
              {THEMES.map((t) => (
                <div
                  key={t}
                  data-theme={t}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setTheme(t);
                    setIsOpen(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setTheme(t);
                      setIsOpen(false);
                    }
                  }}
                  className={`card bg-base-100 border border-base-300 cursor-pointer hover:scale-[1.03] transition-transform ${
                    theme === t ? 'ring-2 ring-primary' : ''
                  }`}
                >
                  <div className="card-body p-3">
                    <div className="flex items-center gap-2">
                      <div className="w-3.5 h-3.5 rounded-full bg-primary shadow-xs shrink-0" />
                      <span className="capitalize text-base-content text-sm font-medium truncate">
                        {t}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1 mt-2">
                      <div className="h-2.5 w-full rounded bg-primary" />
                      <div className="h-2.5 w-full rounded bg-secondary" />
                      <div className="h-2.5 w-full rounded bg-accent" />
                      <div className="h-2.5 w-full rounded bg-neutral" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </motion.dialog>
      )}
    </AnimatePresence>
  );

  return (
    <>
      <motion.button
        type="button"
        onClick={() => setIsOpen(true)}
        className="btn btn-circle btn-ghost btn-sm"
        aria-label="Open theme switcher"
        title="เปลี่ยนธีมสี / Switch Theme"
        whileHover={{ rotate: 15, scale: 1.08 }}
        whileTap={{ scale: 0.92 }}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="12" cy="12" r="5" />
          <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
        </svg>
      </motion.button>
      {typeof document !== 'undefined' ? createPortal(modal, document.body) : null}
    </>
  );
};

export default ThemeSwitcher;
