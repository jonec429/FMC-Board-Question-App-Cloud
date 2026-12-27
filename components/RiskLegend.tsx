import React from 'react';
import CollapsibleAdminBox from './CollapsibleAdminBox';

export default function RiskLegend() {
  return (
    <CollapsibleAdminBox
      storageKey="risk_legend"
      title={<h3 className="font-black text-slate-800 dark:text-white text-base sm:text-lg">Risk Definitions &amp; Criteria</h3>}
      className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm mb-6 overflow-hidden transition-colors"
      headerClassName="p-4 sm:p-6 bg-slate-50 dark:bg-slate-900"
      bodyClassName="p-4 sm:p-6 pt-4"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Academic Risk */}
        <div>
          <h4 className="font-black tracking-widest uppercase text-xs text-slate-500 dark:text-slate-400 mb-3">Academic Risk</h4>
          <p className="text-xs text-slate-400 dark:text-slate-500 mb-3 italic">Requires at least 3 completed blocks (120 questions). Calibrated to the 60% conservative ITE passing floor (±1 SEM buffer).</p>
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <span className="shrink-0 bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300 text-[10px] font-black px-2 py-1 uppercase tracking-widest rounded-full">At Risk</span>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300 leading-snug">Average is &lt; 60% (below conservative passing standard)</p>
            </div>
            <div className="flex items-start gap-3">
              <span className="shrink-0 bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 text-[10px] font-black px-2 py-1 uppercase tracking-widest rounded-full">Attention</span>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300 leading-snug">Average is 60% – 65% (borderline; within 1 SEM margin of error)</p>
            </div>
            <div className="flex items-start gap-3">
              <span className="shrink-0 bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 text-[10px] font-black px-2 py-1 uppercase tracking-widest rounded-full">On Track</span>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300 leading-snug">Average is &gt; 65% (clears passing floor by &ge; 1 SEM buffer)</p>
            </div>
          </div>
        </div>

        {/* Participation Risk */}
        <div>
          <h4 className="font-black tracking-widest uppercase text-xs text-slate-500 dark:text-slate-400 mb-3">Participation Risk</h4>
          <p className="text-xs text-slate-400 dark:text-slate-500 mb-3 italic">Requires at least 3 completed blocks.</p>
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <span className="shrink-0 bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300 text-[10px] font-black px-2 py-1 uppercase tracking-widest rounded-full">At Risk</span>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300 leading-snug">On-time ≤ 50% or 2+ overdue blocks</p>
            </div>
            <div className="flex items-start gap-3">
              <span className="shrink-0 bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 text-[10px] font-black px-2 py-1 uppercase tracking-widest rounded-full">Attention</span>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300 leading-snug">On-time ≤ 75% or 1 overdue block</p>
            </div>
            <div className="flex items-start gap-3">
              <span className="shrink-0 bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 text-[10px] font-black px-2 py-1 uppercase tracking-widest rounded-full">On Track</span>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300 leading-snug">On-time &gt; 75% and 0 overdue blocks</p>
            </div>
          </div>
        </div>

      </div>
      
      {/* Trend Warning */}
      <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-start gap-3">
          <span className="shrink-0 bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 text-[10px] font-black px-2 py-1 uppercase tracking-widest rounded-full">Trend Warning</span>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300 leading-snug">
            Residents whose recent block scores have dropped by 10% or more compared to earlier blocks will also be flagged for Attention.
          </p>
        </div>
      </div>
    </CollapsibleAdminBox>
  );
}
