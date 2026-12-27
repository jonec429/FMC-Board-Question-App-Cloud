import React, { useMemo, useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { PlusCircle, Loader2, Database, Trash2, Calendar, CheckCircle, Save, X, Edit3, Sparkles, Archive, ArchiveRestore, Copy } from './AppIcons';
import { AdminData } from '@/lib/types';
import { partitionYears, RECENT_ITE_YEAR_WINDOW } from '@/lib/questionFilters';
import { getCurrentAcademicYear, formatAcademicYear, getAvailableAcademicYears, getBlockAcademicYear } from '@/lib/academicYear';
import BlockEditor from './BlockEditor'; // We will extract this or keep it here
import { useAdminData } from '@/hooks/useAdminData';
import CollapsibleAdminBox from './CollapsibleAdminBox';

export default function CurriculumManager() {
  const { data: adminData, loading, error, refetch } = useAdminData({ includeQuestions: true });

  const { blocks, block_schedule, questions, results } = adminData || { blocks: [], block_schedule: [], questions: [], results: [] };
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);

  const onRefresh = async () => {
    await refetch();
  };

  // Local state for inline edits
  const [editingDates, setEditingDates] = useState<string | null>(null);
  const [dateForm, setDateForm] = useState({ start: '', end: '' });
  const [editingTitle, setEditingTitle] = useState<string | null>(null);
  const [titleForm, setTitleForm] = useState('');
  // Per-admin block sort preference (independent of residents; saved locally)
  const [adminBlockSort, setAdminBlockSort] = useState<'curriculum' | 'name' | 'date'>('curriculum');
  useEffect(() => {
    try { const s = localStorage.getItem('fmc_admin_block_sort'); if (s === 'name' || s === 'date') setAdminBlockSort(s); } catch {}
  }, []);
  const changeAdminBlockSort = (m: 'curriculum' | 'name' | 'date') => {
    setAdminBlockSort(m);
    try { localStorage.setItem('fmc_admin_block_sort', m); } catch {}
  };
  const [saving, setSaving] = useState(false);
  const [initializing, setInitializing] = useState(false);

  // Derived data
  const resultsCount = useMemo(() => {
    const counts = new Map<string, number>();
    results.forEach((r: import('@/lib/types').Result) => {
      counts.set(r.topic, (counts.get(r.topic) || 0) + 1);
    });
    return counts;
  }, [results]);

  const blockSortKey = (b: import('@/lib/types').Block): number => {
    if (b.sort_order) return b.sort_order; // 0 or null = unset → fall through to title-based order
    const t = b.title || '';
    if (b.block_type === 'demo' || /^demo/i.test(t)) return 9999;
    if (b.block_type === 'bonus' || /bonus/i.test(t)) return 500;
    const m = t.match(/Block\s+(\d+)/i);
    if (m) return parseInt(m[1], 10);
    return 1000;
  };

  const [selectedYear, setSelectedYear] = useState<number>(getCurrentAcademicYear());

  const allAcademicYears = useMemo(() => {
    const years = new Set<number>();
    getAvailableAcademicYears().forEach(y => years.add(y));
    blocks.forEach(b => {
      let year = b.academic_year ? Number(b.academic_year) : 0;
      if (!year || isNaN(year) || year === 0) {
        const sched = block_schedule.find((s: import('@/lib/types').BlockSchedule) => s.block_id === b.id);
        year = getBlockAcademicYear(sched?.start_date, sched?.end_date);
      }
      if (year > 0) years.add(year);
    });
    if (!isNaN(selectedYear) && selectedYear > 0) years.add(selectedYear);
    return Array.from(years).sort().reverse();
  }, [blocks, block_schedule, selectedYear]);

  const sortedBlocks = useMemo(() => {
    const filtered = [...blocks].filter(b => {
      let year = b.academic_year ? Number(b.academic_year) : 0;
      if (!year || isNaN(year) || year === 0) {
        const sched = block_schedule.find((s: import('@/lib/types').BlockSchedule) => s.block_id === b.id);
        year = getBlockAcademicYear(sched?.start_date, sched?.end_date);
      }
      return year === selectedYear;
    });
    if (adminBlockSort === 'name') {
      return filtered.sort((a, b) => (a.title || '').localeCompare(b.title || '', undefined, { sensitivity: 'base' }));
    }
    if (adminBlockSort === 'date') {
      return filtered.sort((a, b) => {
        const da = block_schedule.find(s => s.block_id === a.id)?.end_date || '';
        const db = block_schedule.find(s => s.block_id === b.id)?.end_date || '';
        if (!da && !db) return blockSortKey(a) - blockSortKey(b);
        if (!da) return 1;
        if (!db) return -1;
        return da.localeCompare(db);
      });
    }
    return filtered.sort((a, b) => blockSortKey(a) - blockSortKey(b));
  }, [blocks, selectedYear, adminBlockSort, block_schedule]);

  const getSchedule = (blockId: string) => block_schedule.find(s => s.block_id === blockId);

  // Auto-populate logic
  const uninitialized = sortedBlocks.filter(
    b => (!b.question_ids || b.question_ids.length === 0) && b.block_type !== 'demo'
  );

  const handleInitializeAll = async () => {
    if (!window.confirm(`Auto-populate ${uninitialized.length} block(s) using their existing category filters?`)) return;
    setInitializing(true);
    
    const allYearsInBank = Array.from(new Set(questions.map(q => q.year).filter(Boolean)));
    const { legacy } = partitionYears(allYearsInBank, RECENT_ITE_YEAR_WINDOW);
    const legacySet = new Set(legacy);

    let errorCount = 0;
    for (const block of uninitialized) {
      const cats = block.category_filters || [];
      const matching = questions
        .filter(q => (cats.length === 0 || cats.includes(q.category)) && !legacySet.has(q.year))
        .sort((a, b) => (b.year || '').localeCompare(a.year || ''))
        .slice(0, block.question_count || 40);
        
      const ids = matching.map(q => q.id);
      if (ids.length === 0) {
        errorCount++;
        continue;
      }
      await supabase.from('blocks').update({ question_ids: ids }).eq('id', block.id);
    }
    
    await onRefresh();
    setInitializing(false);
    if (errorCount > 0) alert(`${errorCount} blocks skipped (no matching questions found).`);
  };

  // Date Saving
  const handleSaveDates = async (blockId: string) => {
    try {
      setSaving(true);
      const existing = getSchedule(blockId);
      
      if (!dateForm.start || !dateForm.end) {
        alert("Both start and end dates are required.");
        setSaving(false);
        return;
      }

      let resultError = null;

      if (existing) {
        const { error } = await supabase.from('block_schedule').update({
          start_date: dateForm.start,
          end_date: dateForm.end
        }).eq('id', existing.id);
        resultError = error;
      } else {
        const { error } = await supabase.from('block_schedule').insert({
          id: crypto.randomUUID(), // Explicitly generate ID to bypass any DB default issues
          block_id: blockId,
          start_date: dateForm.start,
          end_date: dateForm.end
        });
        resultError = error;
      }
      
      if (resultError) {
        console.error("Failed to save dates:", resultError);
        alert("Database Error saving dates: " + resultError.message);
      } else {
        // Automatically sync the block's Academic Year based on the Start Date (falling back to Due Date if missing)
        const derivedAy = getBlockAcademicYear(dateForm.start, dateForm.end);
        
        await supabase.from('blocks').update({ academic_year: derivedAy }).eq('id', blockId);
        
        alert(`Dates saved successfully! Block assigned to ${formatAcademicYear(derivedAy)}.`);
      }
      
      await onRefresh();
      setEditingDates(null);
    } catch (err: unknown) {
      console.error("App Crash during save:", err);
      alert("App Crash saving dates: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicateBlock = async (block: import('@/lib/types').Block) => {
    const targetYearStr = window.prompt(`Copy '${block.title}' to which Academic Year? (Enter the ending year, e.g. 2025 for 2024-2025)`, String(selectedYear));
    if (!targetYearStr || isNaN(Number(targetYearStr))) return;
    const targetYear = Number(targetYearStr);
    
    const { error } = await supabase.from('blocks').insert({
      id: crypto.randomUUID(),
      title: `${block.title} (Copy)`,
      block_type: block.block_type,
      question_count: block.question_count,
      academic_year: targetYear,
      is_archived: false,
      category_filters: block.category_filters,
      keyword_filters: block.keyword_filters,
      question_ids: block.question_ids,
      sort_order: block.sort_order,
    });
    
    if (error) {
      console.error(error);
      alert("Error duplicating block: " + error.message);
    } else {
      await onRefresh();
      setSelectedYear(targetYear);
    }
  };

  const handleCreateBlock = async () => {
    const title = window.prompt("Enter new block title (e.g., 'Block 15: Special'):");
    if (!title) return;
    const { error } = await supabase.from('blocks').insert({
      id: crypto.randomUUID(),
      title,
      block_type: 'assigned',
      question_count: 40,
      academic_year: selectedYear,
      is_archived: false,
    });
    
    if (error) {
      console.error(error);
      alert("Error creating block: " + error.message);
    } else {
      await onRefresh();
    }
  };

  const handleDeleteBlock = async (blockId: string, title: string) => {
    const usageCount = resultsCount.get(title) || 0;
    if (usageCount > 0) {
      alert(`Cannot delete: ${usageCount} resident(s) have already recorded scores for this block. Please archive it instead.`);
      return;
    }
    if (!window.confirm(`Permanently delete '${title}'? This cannot be undone.`)) return;
    
    await supabase.from('blocks').delete().eq('id', blockId);
    await onRefresh();
  };

  const handleRenameBlock = async (blockId: string, oldTitle: string) => {
    const newTitle = titleForm.trim();
    if (!newTitle) { alert('Block title cannot be empty.'); return; }
    if (newTitle === oldTitle) { setEditingTitle(null); return; }
    
    const usageCount = resultsCount.get(oldTitle) || 0;
    if (usageCount > 0) {
      if (!window.confirm(`Warning: ${usageCount} resident(s) already have completions or sessions recorded under "${oldTitle}". Renaming this block will also update their completion data to use the new name. Do you want to proceed?`)) {
        return;
      }
    }

    setSaving(true);
    
    if (usageCount > 0) {
      // Update associated completion data and in-progress sessions so they aren't orphaned
      const [{ error: resUpdErr }, { error: sessUpdErr }] = await Promise.all([
        supabase.from('results').update({ topic: newTitle }).eq('topic', oldTitle),
        supabase.from('quiz_sessions').update({ topic: newTitle }).eq('topic', oldTitle),
      ]);
      if (resUpdErr || sessUpdErr) {
        setSaving(false);
        alert('Error propagating block rename to existing completions: ' + (resUpdErr?.message || sessUpdErr?.message));
        return;
      }
    }

    const { error } = await supabase.from('blocks').update({ title: newTitle }).eq('id', blockId);
    setSaving(false);
    if (error) { alert('Error renaming block: ' + error.message); return; }
    setEditingTitle(null);
    await onRefresh();
  };

  const handleToggleArchive = async (block: import('@/lib/types').Block) => {
    const isArchived = block.is_archived;
    const action = isArchived ? 'Unarchive' : 'Archive';
    if (!window.confirm(`${action} '${block.title}'? ${isArchived ? 'It will be visible to residents again.' : 'It will be hidden from residents, but existing scores will be kept.'}`)) return;
    
    const { error } = await supabase.from('blocks').update({ is_archived: !isArchived }).eq('id', block.id);
    if (error) {
      console.error('Archive error:', error);
      alert('Error updating block: ' + error.message);
    }
    await onRefresh();
  };

  // If a block is selected for editing questions
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-32 space-y-4 bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm">
        <Loader2 className="w-12 h-12 text-blue-600 animate-spin" />
        <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">Loading Curriculum Data...</p>
      </div>
    );
  }

  if (error || !adminData) {
    return (
      <div className="flex flex-col items-center justify-center py-32 space-y-4 bg-white dark:bg-slate-900 rounded-3xl border border-red-100 dark:border-red-900/50 bg-red-50 dark:bg-red-950/20 shadow-sm">
        <p className="text-red-500 font-bold">{error?.toString() || 'Failed to load data.'}</p>
        <button onClick={() => window.location.reload()} className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg transition-colors">Retry</button>
      </div>
    );
  }

  if (selectedBlockId) {
    const block = sortedBlocks.find(b => b.id === selectedBlockId);
    if (!block) return null;
    return (
      <BlockEditor 
        block={block} 
        allQuestions={questions} 
        residentsCount={resultsCount.get(block.title) || 0}
        allBlocks={blocks} 
        onBack={() => setSelectedBlockId(null)}
        onSaved={onRefresh}
      />
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Hero */}
      <div className="bg-white dark:bg-slate-900 p-8 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-start md:items-center gap-6 justify-between">
        <div className="flex items-center gap-5">
          <div className="w-14 h-14 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 rounded-2xl flex items-center justify-center shrink-0">
            <Calendar className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-2xl font-black text-slate-800 dark:text-white tracking-tight">Curriculum Manager</h2>
            <p className="text-slate-500 dark:text-slate-400 font-medium max-w-2xl mt-1">
              Manage dates and assign question sets for all blocks.
            </p>
          </div>
        </div>
        <div className="flex gap-3">
          {uninitialized.length > 0 && (
            <button
              onClick={handleInitializeAll}
              disabled={initializing}
              className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-lg transition-all"
            >
              {initializing ? 'Populating...' : `Auto-Populate ${uninitialized.length} Blocks`}
            </button>
          )}
          <button
            onClick={handleCreateBlock}
            className="px-6 py-3 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white font-bold rounded-xl shadow-lg transition-all flex items-center gap-2 border border-transparent dark:border-slate-700"
          >
            <PlusCircle className="w-5 h-5" /> New Block
          </button>
        </div>
      </div>

      {/* Year Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {allAcademicYears.map(year => (
          <button
            key={year}
            onClick={() => setSelectedYear(year)}
            className={`px-4 py-2 font-bold rounded-xl whitespace-nowrap transition-colors ${selectedYear === year ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700'}`}
          >
            {formatAcademicYear(year)}
          </button>
        ))}
        <button
          onClick={() => {
            const newYearStr = window.prompt("Enter new Academic Year ending year (e.g. 2026 for 2025-2026):");
            if (newYearStr && !isNaN(Number(newYearStr))) setSelectedYear(Number(newYearStr));
          }}
          className="px-4 py-2 font-bold rounded-xl whitespace-nowrap transition-colors bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center gap-2"
        >
          <PlusCircle className="w-4 h-4" /> Add Year
        </button>
      </div>

      {/* Sort control */}
      <div className="flex justify-end">
        <select
          value={adminBlockSort}
          onChange={e => changeAdminBlockSort(e.target.value as 'curriculum' | 'name' | 'date')}
          className="text-xs font-bold text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer shadow-sm"
          title="Sort blocks"
        >
          <option value="curriculum">Sort: Curriculum order</option>
          <option value="name">Sort: Name (A–Z)</option>
          <option value="date">Sort: Due date</option>
        </select>
      </div>

      {/* List */}
      <CollapsibleAdminBox
        storageKey="curriculum_blocks_list"
        title={`Curriculum Blocks (${sortedBlocks.length})`}
        subtitle="Manage block schedule dates, question sets, and archives"
      >
        <div className="grid grid-cols-12 gap-4 p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 text-xs font-black text-slate-400 uppercase tracking-widest">
          <div className="col-span-4 pl-4">Block Title</div>
          <div className="col-span-3 text-center">Schedule Dates</div>
          <div className="col-span-2 text-center">Questions</div>
          <div className="col-span-3 text-center">Actions</div>
        </div>
        
        <div className="divide-y divide-slate-50 dark:divide-slate-800/60">
          {sortedBlocks.map(block => {
            const schedule = getSchedule(block.id);
            const isEditingDates = editingDates === block.id;
            const qCount = block.question_ids?.length || 0;
            const isReady = qCount > 0 && schedule?.start_date && schedule?.end_date;

            return (
              <div key={block.id} className="grid grid-cols-12 gap-4 p-4 items-center hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                <div className="col-span-4 pl-4 flex items-center gap-3">
                  <div className={`w-2 h-2 rounded-full ${block.is_archived ? 'bg-slate-300' : isReady ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                  <div>
                    {editingTitle === block.id ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          autoFocus
                          value={titleForm}
                          onChange={e => setTitleForm(e.target.value)}
                          onKeyDown={e => { if (e.key === 'Enter') handleRenameBlock(block.id, block.title); if (e.key === 'Escape') setEditingTitle(null); }}
                          className="text-sm font-bold px-2 py-1 rounded bg-white dark:bg-slate-800 border border-blue-200 dark:border-blue-700 text-slate-800 dark:text-white w-full max-w-[220px] outline-none focus:ring-2 focus:ring-blue-500/20"
                        />
                        <button onClick={() => handleRenameBlock(block.id, block.title)} disabled={saving} className="p-1.5 bg-white dark:bg-slate-800 border border-blue-200 dark:border-blue-700 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg shrink-0" title="Save name">
                          <Save className="w-4 h-4 pointer-events-none" />
                        </button>
                        <button onClick={() => setEditingTitle(null)} className="p-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg shrink-0" title="Cancel">
                          <X className="w-4 h-4 pointer-events-none" />
                        </button>
                      </div>
                    ) : (
                      <div className="group/title flex items-center gap-2">
                        <h3 className={`font-bold ${block.is_archived ? 'text-slate-400 line-through' : 'text-slate-800 dark:text-white'}`}>{block.title}</h3>
                        <button
                          onClick={() => { setEditingTitle(block.id); setTitleForm(block.title); }}
                          className="text-slate-300 dark:text-slate-600 hover:text-blue-500 dark:hover:text-blue-400 opacity-0 group-hover/title:opacity-100 transition-all shrink-0"
                          title="Rename block"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                    <p className="text-xs font-bold text-slate-400 dark:text-slate-500">{resultsCount.get(block.title) || 0} completions{block.is_archived && ' • Archived'}</p>
                  </div>
                </div>

                <div className={isEditingDates ? "col-span-8 flex items-center pl-4" : "col-span-3 flex items-center justify-center"}>
                  {isEditingDates ? (
                    <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 p-2 rounded-xl border border-slate-200 dark:border-slate-700">
                      <input 
                        type="date" 
                        value={dateForm.start} 
                        onChange={e => setDateForm(f => ({ ...f, start: e.target.value }))}
                        className="text-xs font-bold px-2 py-1 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-white border border-slate-200 dark:border-slate-700"
                      />
                      <span className="text-slate-400">to</span>
                      <input 
                        type="date" 
                        value={dateForm.end} 
                        onChange={e => setDateForm(f => ({ ...f, end: e.target.value }))}
                        className="text-xs font-bold px-2 py-1 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-white border border-slate-200 dark:border-slate-700"
                      />
                      <button onClick={() => handleSaveDates(block.id)} disabled={saving} className="p-2 ml-1 cursor-pointer bg-white dark:bg-slate-800 border border-blue-200 dark:border-blue-700 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg shadow-sm transition-all flex items-center justify-center">
                        <Save className="w-5 h-5 pointer-events-none" />
                      </button>
                      <button onClick={() => setEditingDates(null)} className="p-2 cursor-pointer bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg shadow-sm transition-all flex items-center justify-center">
                        <X className="w-5 h-5 pointer-events-none" />
                      </button>
                    </div>
                  ) : (
                    <div className="group flex items-center gap-3 cursor-pointer" onClick={() => {
                      setEditingDates(block.id);
                      setDateForm({ start: schedule?.start_date || '', end: schedule?.end_date || '' });
                    }}>
                      {schedule ? (
                        <div className="text-center">
                          <p className="font-bold text-slate-700 dark:text-slate-200 text-sm">
                            {new Date(schedule.start_date + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric'})} - {new Date(schedule.end_date + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric'})}
                          </p>
                        </div>
                      ) : (block.block_type === 'bonus' || /bonus/i.test(block.title)) ? (
                        <span className="text-indigo-600 dark:text-indigo-300 font-bold text-sm bg-indigo-50 dark:bg-indigo-950/60 px-3 py-1 rounded-full">⚡ Bonus (Optional)</span>
                      ) : (
                        <span className="text-amber-500 font-bold text-sm bg-amber-50 dark:bg-amber-950/60 px-3 py-1 rounded-full">Set Dates</span>
                      )}
                      <Edit3 className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-blue-500 transition-colors opacity-0 group-hover:opacity-100" />
                    </div>
                  )}
                </div>

                <div className={`col-span-2 flex flex-col items-center justify-center gap-1 ${isEditingDates ? 'hidden' : ''}`}>
                  {qCount > 0 ? (
                    <>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded-full text-xs font-bold border border-emerald-100 dark:border-emerald-800/60">
                        <CheckCircle className="w-3.5 h-3.5" /> {qCount}
                      </span>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Questions</span>
                    </>
                  ) : (
                    <>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 rounded-full text-xs font-bold border border-amber-100 dark:border-amber-800/60">
                        <Sparkles className="w-3.5 h-3.5" /> 0
                      </span>
                      <span className="text-[10px] font-bold text-amber-500 dark:text-amber-400 uppercase tracking-wide">Needs Qs</span>
                    </>
                  )}
                </div>

                <div className={`col-span-3 flex flex-col items-center justify-center gap-2 pr-4 ${isEditingDates ? 'hidden' : ''}`}>
                  <button 
                    onClick={() => setSelectedBlockId(block.id)}
                    className="w-24 px-3 py-1.5 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-600 dark:text-blue-300 font-bold text-xs rounded-lg transition-colors"
                  >
                    Builder
                  </button>
                  <div className="flex items-center justify-center gap-3">
                  <button 
                    onClick={() => handleDuplicateBlock(block)}
                    className="p-1.5 text-slate-300 dark:text-slate-600 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg transition-colors"
                    title="Duplicate Block"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  {block.is_archived ? (
                    <button 
                      onClick={() => handleToggleArchive(block)}
                      className="p-1.5 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg transition-colors"
                      title="Unarchive Block"
                    >
                      <ArchiveRestore className="w-4 h-4" />
                    </button>
                  ) : (
                    <button 
                      onClick={() => handleToggleArchive(block)}
                      className="p-1.5 text-slate-300 dark:text-slate-600 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded-lg transition-colors"
                      title="Archive Block"
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                  )}
                  <button 
                    onClick={() => handleDeleteBlock(block.id, block.title)}
                    className="p-1.5 text-slate-300 dark:text-slate-600 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors"
                    title="Delete Block"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </CollapsibleAdminBox>
    </div>
  );
}
