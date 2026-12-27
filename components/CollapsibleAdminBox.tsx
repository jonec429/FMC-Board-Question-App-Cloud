'use client';

import React, { useState, useEffect, useId } from 'react';
import { ChevronDown } from './AppIcons';

interface CollapsibleAdminBoxProps {
  storageKey: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  headerRight?: React.ReactNode;
  defaultExpanded?: boolean;
  className?: string;
  headerClassName?: string;
  bodyClassName?: string;
  chevronClassName?: string;
  children: React.ReactNode;
}

export default function CollapsibleAdminBox({
  storageKey,
  title,
  subtitle,
  headerRight,
  defaultExpanded = true,
  className = 'bg-white dark:bg-slate-900 rounded-2xl sm:rounded-[32px] border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden transition-colors',
  headerClassName = 'p-4 sm:p-6 bg-slate-50/50 dark:bg-slate-950/60',
  bodyClassName = '',
  chevronClassName = 'text-slate-400 dark:text-slate-500',
  children,
}: CollapsibleAdminBoxProps) {
  const [isExpanded, setIsExpanded] = useState<boolean>(defaultExpanded);
  const panelId = useId();
  const fullKey = `fmc_admin_box_${storageKey}`;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(fullKey);
      if (saved === 'true') setIsExpanded(true);
      else if (saved === 'false') setIsExpanded(false);
    } catch {
      // Ignore storage errors
    }
  }, [fullKey]);

  const toggle = () => {
    setIsExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(fullKey, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  return (
    <section className={className}>
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${headerClassName} ${
          isExpanded ? 'border-b border-slate-100 dark:border-slate-800' : ''
        }`}
      >
        <button
          type="button"
          onClick={toggle}
          aria-expanded={isExpanded}
          aria-controls={panelId}
          className="flex-1 min-w-0 flex items-start sm:items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 rounded-xl group cursor-pointer"
          title={isExpanded ? 'Collapse section' : 'Expand section'}
        >
          <ChevronDown
            className={`w-4 h-4 mt-0.5 sm:mt-0 shrink-0 transition-transform duration-200 ${chevronClassName} ${
              isExpanded ? 'rotate-0' : '-rotate-90'
            }`}
          />
          <div className="min-w-0 flex-1">
            {typeof title === 'string' ? (
              <h3 className="font-black text-slate-800 dark:text-white truncate">{title}</h3>
            ) : (
              title
            )}
            {subtitle && (
              <div className="mt-0.5">
                {typeof subtitle === 'string' ? (
                  <p className="text-xs font-bold text-slate-400 dark:text-slate-500">{subtitle}</p>
                ) : (
                  subtitle
                )}
              </div>
            )}
          </div>
        </button>
        {headerRight && (
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 shrink-0">
            {headerRight}
          </div>
        )}
      </div>

      <div id={panelId} className={isExpanded ? bodyClassName : 'hidden'}>
        {children}
      </div>
    </section>
  );
}
