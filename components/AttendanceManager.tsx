'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { Users, Clipboard, Check, AlertTriangle, Save, Loader2, Database, PlusCircle, Calendar, FileText, Search } from './AppIcons';
import { withTimeout } from '@/lib/utils';
import Papa from 'papaparse';
import { getCurrentAcademicYear, getAvailableAcademicYears, formatAcademicYear, deriveLabel, isGraduated } from '@/lib/academicYear';
import { Pencil, Trash2, History, Download, CheckCircle2, X } from 'lucide-react';
import { fetchAllPages } from '@/lib/supabasePagination';
import CollapsibleAdminBox from './CollapsibleAdminBox';

export default function AttendanceManager() {
  const [activeTab, setActiveTab] = useState<'bulk' | 'manual' | 'history'>('bulk');
  const [pasteContent, setPasteContent] = useState('');
  const [parsedData, setParsedData] = useState<{
    raw: string;
    name: string;
    email: string | null;
    session_date: string;
    topic_suffix: string;
    matched: boolean;
  }[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [roster, setRoster] = useState<{ email: string; full_name: string; class_label: string; matched_label: string; track?: string; status?: string }[]>([]);
  const [blocks, setBlocks] = useState<import('@/lib/types').Block[]>([]);
  const [selectedYear, setSelectedYear] = useState<number>(getCurrentAcademicYear());
  const [selectedBlockId, setSelectedBlockId] = useState<string>('');

  // Manual Award state (multi-resident selection)
  const [selectedEmails, setSelectedEmails] = useState<string[]>([]);
  const [manualSearch, setManualSearch] = useState('');
  const [manualPoints, setManualPoints] = useState<number>(1);
  const [manualDate, setManualDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [manualDescription, setManualDescription] = useState<string>('');
  const [manualSaving, setManualSaving] = useState(false);
  const [manualSuccessMsg, setManualSuccessMsg] = useState<string | null>(null);
  const [showGraduates, setShowGraduates] = useState(false);

  // History & Point Editor state
  const [historyRecords, setHistoryRecords] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [historyEditingId, setHistoryEditingId] = useState<string | null>(null);
  const [historyEditingPoints, setHistoryEditingPoints] = useState<number>(1);
  const [historySaving, setHistorySaving] = useState(false);
  const [reconciliationLog, setReconciliationLog] = useState<{
    mode: 'bulk' | 'manual';
    blockTitle: string;
    timestamp: string;
    insertedCount: number;
    skippedCount: number;
    unmatchedNames: string[];
    skippedEntries: Array<{ email: string; name?: string; date?: string; topic: string; reason: string }>;
  } | null>(null);
  const [showSkippedDetails, setShowSkippedDetails] = useState(false);
  const [parseNotice, setParseNotice] = useState<string | null>(null);

  useEffect(() => {
    async function fetchData() {
      try {
        const [rosterRes, blocksRes] = await Promise.all([
          withTimeout(supabase.from('authorized_roster').select('email, name, cohort_year, pgy, track, status, pgy_override, graduated_year')),
          withTimeout(supabase.from('blocks').select('*').order('sort_order', { ascending: true }))
        ]);
        if (rosterRes.data) {
          setRoster(rosterRes.data.map((r: { email: string; name: string; cohort_year: number; pgy: string; track?: string; status?: string; pgy_override?: number; graduated_year?: number; }) => ({
            email: r.email,
            full_name: r.name,
            class_label: deriveLabel(r, selectedYear),
            matched_label: '', // Added to satisfy type
            track: r.track,
            status: r.status
          })));
        }
        if (blocksRes.data) {
          setBlocks(blocksRes.data);
        }
      } catch (err) {
        console.error('Attendance fetch error:', err);
      }
    }
    fetchData();
  }, [selectedYear]);

  const sortedRoster = [...roster].sort((a, b) => {
    const nameA = a.full_name || '';
    const nameB = b.full_name || '';
    return nameA.localeCompare(nameB);
  });

  const activeManualRoster = sortedRoster.filter(r => {
    const label = (r.class_label || '').toLowerCase();
    const status = (r.status || '').toLowerCase();
    return !label.includes('graduated') && status !== 'graduated' && status !== 'inactive';
  });

  const filteredManualRoster = activeManualRoster.filter(r => {
    if (!manualSearch.trim()) return true;
    const q = manualSearch.toLowerCase();
    return (
      (r.full_name && r.full_name.toLowerCase().includes(q)) ||
      (r.email && r.email.toLowerCase().includes(q)) ||
      (r.class_label && r.class_label.toLowerCase().includes(q))
    );
  });

  const normalizeClass = (val: string) => val.toLowerCase().replace(/[-\s]/g, '');

  const getClassEmails = (classKeyword: string) => {
    const target = normalizeClass(classKeyword);
    return activeManualRoster
      .filter(r => normalizeClass(r.class_label || '').includes(target))
      .map(r => r.email);
  };

  const isClassSelected = (classKeyword: string) => {
    const emails = getClassEmails(classKeyword);
    return emails.length > 0 && emails.every(e => selectedEmails.includes(e));
  };

  const toggleSelectEmail = (email: string) => {
    setSelectedEmails(prev =>
      prev.includes(email) ? prev.filter(e => e !== email) : [...prev, email]
    );
  };

  const handleSelectAllFiltered = () => {
    const allFilteredEmails = filteredManualRoster.map(r => r.email);
    const isAllSelected = allFilteredEmails.length > 0 && allFilteredEmails.every(e => selectedEmails.includes(e));

    if (isAllSelected) {
      setSelectedEmails(prev => prev.filter(e => !allFilteredEmails.includes(e)));
    } else {
      const newSet = new Set([...selectedEmails, ...allFilteredEmails]);
      setSelectedEmails(Array.from(newSet));
    }
  };

  const handleSelectByClass = (classKeyword: string) => {
    const matchingEmails = getClassEmails(classKeyword);
    if (matchingEmails.length === 0) return;
    const allSelected = matchingEmails.every(e => selectedEmails.includes(e));
    if (allSelected) {
      setSelectedEmails(prev => prev.filter(e => !matchingEmails.includes(e)));
    } else {
      setSelectedEmails(Array.from(new Set([...selectedEmails, ...matchingEmails])));
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (text) {
        setPasteContent(text); // Also show it in the textarea
        processCSVContent(text);
      } else {
        setLoading(false);
      }
    };
    reader.readAsText(file);
    // Reset file input so same file can be uploaded again if needed
    e.target.value = '';
  };

  const handleSmartPaste = () => {
    setLoading(true);
    processCSVContent(pasteContent);
  };

  const parseSessionDate = (rawDate: string, fallback: string): string => {
    const trimmedDate = (rawDate || '').trim();
    if (!trimmedDate) return fallback;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) return trimmedDate;
    // JS Date.parse rejects generic abbreviations like "ET", "CT", "MT", "PT"
    const cleaned = trimmedDate.replace(/\s+(?:ET|CT|MT|PT|AT|HT)\b/gi, '').trim();
    try {
      const parsed = new Date(cleaned);
      if (!isNaN(parsed.getTime())) {
        const y = parsed.getFullYear();
        const m = String(parsed.getMonth() + 1).padStart(2, '0');
        const d = String(parsed.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
      }
    } catch {}
    return fallback;
  };

  const processCSVContent = async (csvString: string) => {
    setParseNotice(null);
    if (!csvString || !csvString.trim()) {
      alert("No data found.");
      setLoading(false);
      return;
    }

    let data: string[][] = [];

    // Check if input contains HTML table elements (e.g. <table, <tr, <td)
    const trimmed = csvString.trim();
    if (/<table|<tr|<td/i.test(trimmed)) {
      try {
        let htmlToParse = trimmed;
        // If HTML was saved/exported inside CSV cells (doubled quotes "" or leading CSV commas/quotes),
        // unwrap the CSV cells first so DOMParser receives clean HTML.
        if (/^,*"<(?:table|tr|td|th|thead|tbody)/im.test(trimmed)) {
          const unwrapped = await new Promise<string[][]>((resolve) => {
            Papa.parse(trimmed, {
              header: false,
              skipEmptyLines: true,
              complete: (results) => resolve((results.data as string[][]) || []),
              error: () => resolve([])
            });
          });
          if (unwrapped.length > 0) {
            htmlToParse = unwrapped
              .flat()
              .map(cell => (cell || '').trim())
              .filter(Boolean)
              .join('\n');
          }
        }

        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlToParse, 'text/html');
        const extractTableRows = (root: Element | Document) =>
          Array.from(root.querySelectorAll('tr'))
            .map(tr => Array.from(tr.querySelectorAll('td, th')).map(td => td.textContent?.trim() || ''))
            .filter(row => row.some(cell => cell.length > 0));

        const isGranularHeader = (row: string[]) => {
          const lower = row.map(c => c.toLowerCase());
          return (
            (lower.includes('person') && lower.includes('conference') && lower.some(c => /^date(?:\s*\/\s*time|\s+time)?$/i.test(c))) ||
            (lower.includes('timestamp') && lower.includes('resident'))
          );
        };

        const tables = Array.from(doc.querySelectorAll('table'))
          .map(t => extractTableRows(t))
          .filter(rows => rows.length > 0);

        if (tables.length > 0) {
          // Prefer the first Details table (ignoring Summary-of-totals or duplicate appended tables)
          const detailsTable = tables.find(rows => rows.slice(0, 10).some(isGranularHeader));
          data = detailsTable || tables[0];
        } else {
          data = extractTableRows(doc);
        }
      } catch (e) {
        console.warn('DOMParser failed, falling back to PapaParse', e);
      }
    }

    // Fallback to PapaParse if HTML parsing didn't produce data
    if (data.length === 0) {
      data = await new Promise<string[][]>((resolve) => {
        Papa.parse(csvString, {
          header: false,
          skipEmptyLines: true,
          complete: (results) => resolve((results.data as string[][]) || []),
          error: () => resolve([])
        });
      });
    }

    if (data.length === 0) {
      alert("No data found.");
      setLoading(false);
      return;
    }

    const newParsedData: {
      raw: string;
      name: string;
      email: string | null;
      session_date: string;
      topic_suffix: string;
      matched: boolean;
    }[] = [];
    const today = new Date().toISOString().split('T')[0];

    // Find header row by looking for known columns. Scan deeper to prioritize granular over summary.
    let headerRowIndex = -1;
    let format: 'granular' | 'summary' | 'ni_granular' | 'unknown' = 'unknown';

    for (let i = 0; i < Math.min(100, data.length); i++) {
       const row = data[i].map(c => c ? c.trim().toLowerCase() : '');
       if (row.includes('person') && row.includes('conference') && row.some(c => /^date(?:\s*\/\s*time|\s+time)?$/i.test(c))) {
           headerRowIndex = i;
           format = 'ni_granular';
           break;
       } else if (row.includes('timestamp') && row.includes('resident')) {
           headerRowIndex = i;
           format = 'granular';
           break;
       } else if (row.includes('person') && row.includes('present') && format === 'unknown') {
           headerRowIndex = i;
           format = 'summary';
       }
    }

    if (format === 'granular') {
       const headers = data[headerRowIndex].map(h => h ? h.trim() : '');
       const residentIdx = headers.findIndex(h => /^(resident|name|full\s*name|person)$/i.test(h.trim()));
       const emailIdx = headers.findIndex(h => /^email$/i.test(h.trim()));
       const dateIdx = headers.findIndex(h => /^(conf(erence)?\s*date|session\s*date|date)$/i.test(h.trim()));
       const topicIdx = headers.findIndex(h => /^(topic|lecture|conference|session|title)$/i.test(h.trim()));
       const statusIdx = headers.findIndex(h => /^status$/i.test(h.trim()));
       const pointsIdx = headers.findIndex(h => /^(academic\s*points|points|pts)$/i.test(h.trim()));

       for (let i = headerRowIndex + 1; i < data.length; i++) {
           const row = data[i];
           const status = statusIdx >= 0 ? row[statusIdx]?.trim() : '';
           const points = pointsIdx >= 0 ? parseInt(row[pointsIdx]) || 0 : 0;
           
           if (status === 'Attended' || points > 0) {
               const residentName = residentIdx >= 0 ? row[residentIdx]?.trim() : '';
               const email = emailIdx >= 0 ? row[emailIdx]?.trim() : '';
               const rawConfDate = dateIdx >= 0 ? row[dateIdx]?.trim() : '';
               const topic = topicIdx >= 0 ? row[topicIdx]?.trim() : '';
               
               const confDate = parseSessionDate(rawConfDate, today);

               const resident = roster.find(r => 
                   (email && r.email && email.toLowerCase() === r.email.toLowerCase()) || 
                   (residentName && r.full_name && r.full_name.toLowerCase() === residentName.toLowerCase()) ||
                   (residentName && r.full_name && r.full_name.toLowerCase().includes(residentName.toLowerCase()))
               );
               
               newParsedData.push({
                   raw: `${residentName} - ${topic || 'Conference'} (${confDate})`,
                   name: resident?.full_name || residentName,
                   email: resident?.email || null,
                   session_date: confDate,
                   topic_suffix: topic,
                   matched: !!resident
               });
           }
       }
    } 
    else if (format === 'ni_granular') {
       const headers = data[headerRowIndex].map(h => h ? h.trim() : '');
       const personIdx = headers.findIndex(h => /^(person|resident|name|full\s*name)$/i.test(h.trim()));
       const confIdx = headers.findIndex(h => /^(conference|topic|lecture|title|session)$/i.test(h.trim()));
       const dateIdx = headers.findIndex(h => /^(date(?:\s*\/\s*time|\s+time)?|conf(erence)?\s*date|session\s*date)$/i.test(h.trim()));
       const presentCol = headers.findIndex(h => /^(present|attended)$/i.test(h.trim()));
       const presentIdx = presentCol >= 0 ? presentCol : headers.findIndex(h => /^status$/i.test(h.trim()));
       const roleStatusIdx = presentCol >= 0 ? headers.findIndex(h => /^status$/i.test(h.trim())) : -1;

       for (let i = headerRowIndex + 1; i < data.length; i++) {
           const row = data[i];
           const person = personIdx >= 0 ? row[personIdx]?.trim() : '';
           const conf = confIdx >= 0 ? row[confIdx]?.trim() : '';
           const rawDate = dateIdx >= 0 ? row[dateIdx]?.trim() : '';
           const present = presentIdx >= 0 ? row[presentIdx]?.trim().toLowerCase() : '';

           if (!person || person === 'Totals:' || person.toLowerCase() === 'grand totals') continue;
           if (roleStatusIdx >= 0) {
             const roleStatus = (row[roleStatusIdx] || '').trim();
             if (roleStatus && !/resident/i.test(roleStatus) && /faculty|director|coordinator|staff|attending/i.test(roleStatus)) {
               continue;
             }
           }

           if (present === 'true' || present === '1' || present === 'yes' || present === 't') {
               const resident = roster.find(r => {
                  if (!r.full_name || !person) return false;
                  const parts = person.split(',');
                  if (parts.length >= 2) {
                      const last = parts[0].trim().toLowerCase();
                      const first = parts[1].trim().toLowerCase().split(' ')[0];
                      const rName = r.full_name.toLowerCase();
                      return rName.includes(last) && rName.includes(first);
                  }
                  return r.full_name.toLowerCase().includes(person.toLowerCase());
               });

               const confDate = parseSessionDate(rawDate, today);

               let topicName = conf;
               const separator = ':: ';
               if (conf.includes(separator)) {
                   topicName = conf.split(separator).pop()?.trim() || conf;
               }

               newParsedData.push({
                   raw: `${person} - ${topicName} (${confDate})`,
                   name: resident?.full_name || person,
                   email: resident?.email || null,
                   session_date: confDate,
                   topic_suffix: topicName,
                   matched: !!resident
               });
           }
       }
    }
    else if (format === 'summary') {
       const headers = data[headerRowIndex].map(h => h ? h.trim() : '');
       const personIdx = headers.indexOf('Person');
       const presentIdx = headers.indexOf('Present');

       for (let i = headerRowIndex + 1; i < data.length; i++) {
           const row = data[i];
           const person = personIdx >= 0 ? row[personIdx]?.trim() : '';
           // Ignore totals rows & header repeats
           if (!person || person.toLowerCase() === 'totals:' || person.toLowerCase() === 'grand totals' || person.toLowerCase() === 'person') continue;

           const presentCount = presentIdx >= 0 ? parseInt(row[presentIdx]) || 0 : 0;
           
           if (presentCount > 0) {
               const resident = roster.find(r => {
                  if (!r.full_name || !person) return false;
                  const parts = person.split(',');
                  if (parts.length >= 2) {
                      const last = parts[0].trim().toLowerCase();
                      const first = parts[1].trim().toLowerCase().split(' ')[0];
                      const rName = r.full_name.toLowerCase();
                      return rName.includes(last) && rName.includes(first);
                  }
                  return r.full_name.toLowerCase().includes(person.toLowerCase());
               });
               
               for(let j=0; j < presentCount; j++) {
                   newParsedData.push({
                       raw: `${person} (Credit ${j+1}/${presentCount})`,
                       name: resident?.full_name || person,
                       email: resident?.email || null,
                       session_date: today,
                       topic_suffix: '',
                       matched: !!resident
                   });
               }
           }
       }
    } 
    else {
       // Fallback unstructured
       const rawItems = csvString.split(/[\n,]+/).map(i => i.trim()).filter(Boolean);
       rawItems.forEach(item => {
          const lowerItem = item.toLowerCase();
          const resident = roster.find(r => 
            (r.email && lowerItem.includes(r.email.toLowerCase())) || 
            (r.full_name && r.full_name.toLowerCase().includes(lowerItem)) ||
            (r.full_name && lowerItem.includes(r.full_name.toLowerCase()))
          );
          newParsedData.push({
            raw: item,
            name: resident?.full_name || item,
            email: resident?.email || null,
            session_date: today,
            topic_suffix: '',
            matched: !!resident
          });
       });
    }
    
    if (newParsedData.length === 0) {
      const headerPreview = headerRowIndex >= 0 ? data[headerRowIndex].filter(Boolean).join(', ') : (data[0]?.filter(Boolean).slice(0, 6).join(', ') || 'none');
      setParseNotice(`0 attended entries found (rows extracted: ${data.length}, format: ${format}, headers: ${headerPreview}).`);
    }
    setParsedData(newParsedData);
    setLoading(false);
  };

  const saveAttendance = async () => {
    if (!selectedBlockId) {
      alert("Please select a target Block to assign this attendance to.");
      return;
    }
    const targetBlock = blocks.find(b => b.id === selectedBlockId);
    if (!targetBlock) return;

    setSaving(true);
    
    const validEntries = parsedData.filter(p => p.matched).map(p => {
      const topicString = p.topic_suffix 
        ? `[AY ${selectedYear}] Block: ${targetBlock.title} - ${p.topic_suffix}`
        : `[AY ${selectedYear}] Block: ${targetBlock.title}`;
      return {
        resident_email: p.email,
        resident_name: p.name,
        date: p.session_date,
        status: 'Attended',
        points: 1,
        topic: topicString
      };
    });

    if (validEntries.length === 0) {
      alert("No matched residents to save.");
      setSaving(false);
      return;
    }

    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      const res = await fetch('/api/admin/bulk-attendance', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          ...(session?.access_token ? { 'Authorization': `Bearer ${session.access_token}` } : {})
        },
        body: JSON.stringify({ entries: validEntries })
      });

      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.error || 'Failed to save attendance');
      }

      const insertedCount = typeof resData.insertedCount === 'number' ? resData.insertedCount : (resData.count ?? validEntries.length);
      const skippedCount = typeof resData.skippedCount === 'number' ? resData.skippedCount : 0;
      const unmatchedNames = parsedData.filter(p => !p.matched).map(p => p.name);

      setReconciliationLog({
        mode: 'bulk',
        blockTitle: targetBlock.title,
        timestamp: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
        insertedCount,
        skippedCount,
        unmatchedNames,
        skippedEntries: Array.isArray(resData.skippedEntries) ? resData.skippedEntries : [],
      });
      setShowSkippedDetails(false);
      setParsedData([]);
      setPasteContent('');
    } catch (e: unknown) {
      alert('Error saving attendance: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setSaving(false);
    }
  };

  const fetchAttendanceHistory = async () => {
    setLoadingHistory(true);
    try {
      const data = await fetchAllPages((from, to) =>
        supabase
          .from('attendance')
          .select('*')
          .order('created_at', { ascending: false })
          .order('id', { ascending: true })
          .range(from, to)
      );
      setHistoryRecords(data || []);
    } catch (e) {
      console.error('Error fetching attendance history:', e);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleExportAttendanceCsv = (recordsToExport: any[]) => {
    if (recordsToExport.length === 0) return;
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = ['Date', 'Resident Name', 'Resident Email', 'Topic / Block', 'Points', 'Status'];
    const rows = recordsToExport.map((a) => [
      esc(a.date || ''),
      esc(a.resident_name || ''),
      esc(a.resident_email || ''),
      esc(a.topic || ''),
      a.points ?? 1,
      esc(a.status || 'Attended'),
    ].join(','));
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `FMC_Attendance_Reconciliation_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (activeTab === 'history') {
      fetchAttendanceHistory();
    }
  }, [activeTab]);

  const handleEditHistoryPoints = async (id: string) => {
    setHistorySaving(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/admin/points', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { 'Authorization': `Bearer ${session.access_token}` } : {})
        },
        body: JSON.stringify({ attendanceId: id, points: historyEditingPoints })
      });
      if (res.ok) {
        setHistoryRecords(prev => prev.map(a => a.id === id ? { ...a, points: historyEditingPoints } : a));
        setHistoryEditingId(null);
      } else {
        const err = await res.json();
        alert('Failed to update points: ' + (err.error || 'Unknown error'));
      }
    } catch (e: any) {
      alert('Error updating points: ' + e.message);
    } finally {
      setHistorySaving(false);
    }
  };

  const handleDeleteHistory = async (id: string) => {
    if (!confirm('Are you sure you want to delete this attendance record? This will remove the points as well.')) {
      return;
    }
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/admin/points', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { 'Authorization': `Bearer ${session.access_token}` } : {})
        },
        body: JSON.stringify({ attendanceId: id })
      });
      if (res.ok) {
        setHistoryRecords(prev => prev.filter(a => a.id !== id));
      } else {
        const err = await res.json();
        alert('Failed to delete attendance: ' + (err.error || 'Unknown error'));
      }
    } catch (e: any) {
      alert('Error deleting attendance: ' + e.message);
    }
  };

  const handleManualSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualSuccessMsg(null);

    if (selectedEmails.length === 0) {
      alert("Please select at least one resident from the roster.");
      return;
    }
    if (!selectedBlockId) {
      alert("Please select a target Block to assign points to.");
      return;
    }

    const targetBlock = blocks.find(b => b.id === selectedBlockId);
    if (!targetBlock) return;

    setManualSaving(true);

    const baseTopic = `[AY ${selectedYear}] Block: ${targetBlock.title}`;
    const fullTopic = manualDescription.trim()
      ? `${baseTopic} - ${manualDescription.trim()}`
      : baseTopic;

    const validEntries = selectedEmails.map(email => {
      const resident = roster.find(r => r.email === email);
      return {
        resident_email: email,
        resident_name: resident?.full_name || email,
        date: manualDate || new Date().toISOString().split('T')[0],
        status: 'Attended',
        points: manualPoints > 0 ? manualPoints : 1,
        topic: fullTopic
      };
    });

    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      const res = await fetch('/api/admin/bulk-attendance', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          ...(session?.access_token ? { 'Authorization': `Bearer ${session.access_token}` } : {})
        },
        body: JSON.stringify({ entries: validEntries })
      });

      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.error || 'Failed to award attendance points');
      }

      const insertedCount = typeof resData.insertedCount === 'number' ? resData.insertedCount : (resData.count ?? validEntries.length);
      const skippedCount = typeof resData.skippedCount === 'number' ? resData.skippedCount : 0;

      setReconciliationLog({
        mode: 'manual',
        blockTitle: targetBlock.title,
        timestamp: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
        insertedCount,
        skippedCount,
        unmatchedNames: [],
        skippedEntries: Array.isArray(resData.skippedEntries) ? resData.skippedEntries : [],
      });
      setShowSkippedDetails(false);
      setManualSuccessMsg(
        skippedCount > 0
          ? `Credited ${insertedCount} resident(s) (${manualPoints} pt each); skipped ${skippedCount} duplicate(s).`
          : `Successfully awarded ${manualPoints} point(s) to ${insertedCount} resident(s)!`
      );
      setSelectedEmails([]);
      setManualDescription('');
      setManualPoints(1);
    } catch (err: unknown) {
      alert('Error awarding manual attendance: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setManualSaving(false);
    }
  };

  return (
    <div className="space-y-8 animate-in slide-in-from-right-4 duration-500 pb-20">
      <div className="bg-white dark:bg-slate-900 p-8 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-6">
          <div className="w-16 h-16 bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 rounded-2xl flex items-center justify-center shrink-0">
            <Database className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-2xl font-black text-slate-800 dark:text-white tracking-tight">Attendance Center</h2>
            <p className="text-slate-500 dark:text-slate-400 font-medium max-w-lg">Bulk import monthly New Innovations reports or manually award attendance points to specific residents.</p>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl shrink-0 border border-slate-200/50 dark:border-slate-700/50">
          <button
            onClick={() => { setActiveTab('bulk'); setManualSuccessMsg(null); }}
            className={`px-5 py-2.5 rounded-xl font-extrabold text-sm flex items-center gap-2 transition-all ${
              activeTab === 'bulk'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Clipboard className="w-4 h-4" />
            Bulk Import (NI Export)
          </button>
          <button
            onClick={() => { setActiveTab('manual'); setManualSuccessMsg(null); }}
            className={`px-5 py-2.5 rounded-xl font-extrabold text-sm flex items-center gap-2 transition-all ${
              activeTab === 'manual'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <PlusCircle className="w-4 h-4" />
            Manual Point Award
          </button>
        </div>
      </div>

      {reconciliationLog && (
        <div className="bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-4 sm:p-5 space-y-2 animate-fade-in">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm">
                <p className="font-black text-emerald-900 dark:text-emerald-100">
                  Attendance Reconciliation ({reconciliationLog.mode === 'bulk' ? 'Bulk NI Import' : 'Manual Award'} · {reconciliationLog.blockTitle} · {reconciliationLog.timestamp})
                </p>
                <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs font-bold">
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200">
                    ✓ {reconciliationLog.insertedCount} Credited
                  </span>
                  {reconciliationLog.skippedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowSkippedDetails(v => !v)}
                      className="px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 hover:underline cursor-pointer"
                    >
                      ↺ {reconciliationLog.skippedCount} Duplicate(s) Skipped {showSkippedDetails ? '▲' : '▼'}
                    </button>
                  )}
                  {reconciliationLog.unmatchedNames.length > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-red-100 dark:bg-red-900/60 text-red-800 dark:text-red-200">
                      ! {reconciliationLog.unmatchedNames.length} Unmatched in Roster
                    </span>
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReconciliationLog(null)}
              className="p-1 text-emerald-600/70 hover:text-emerald-900 dark:hover:text-emerald-100 rounded-lg"
              aria-label="Dismiss reconciliation log"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {showSkippedDetails && reconciliationLog.skippedEntries.length > 0 && (
            <div className="ml-8 mt-2 p-3 bg-white/80 dark:bg-slate-900/70 rounded-xl border border-amber-200 dark:border-amber-800/50 text-xs space-y-1 max-h-40 overflow-y-auto">
              {reconciliationLog.skippedEntries.map((s, idx) => (
                <div key={idx} className="flex justify-between gap-2 text-slate-600 dark:text-slate-300">
                  <span className="font-bold truncate">{s.name || s.email}</span>
                  <span className="text-amber-700 dark:text-amber-400 shrink-0">{s.date || 'Today'} · {s.reason}</span>
                </div>
              ))}
            </div>
          )}
          {reconciliationLog.unmatchedNames.length > 0 && (
            <p className="ml-8 text-xs text-red-700 dark:text-red-300 font-medium">
              Unmatched names skipped: {reconciliationLog.unmatchedNames.join(', ')}
            </p>
          )}
        </div>
      )}

      {activeTab === 'bulk' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          <div className="space-y-4">
            <CollapsibleAdminBox
              storageKey="attendance_ingestion"
              bodyClassName="p-6 sm:p-8"
              title={
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-slate-900 dark:bg-slate-800 rounded-xl text-white">
                    <Clipboard className="w-5 h-5" />
                  </div>
                  <h3 className="text-xl font-black text-slate-800 dark:text-white">NI Data Ingestion</h3>
                </div>
              }
            >

              <div className="grid grid-cols-2 gap-4 mb-6">
                <div>
                  <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Academic Year</label>
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(Number(e.target.value))}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white rounded-xl px-4 py-3 font-medium outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none"
                  >
                    {getAvailableAcademicYears().map(year => (
                      <option key={year} value={year}>{formatAcademicYear(year)}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Target Block</label>
                  <select
                    value={selectedBlockId}
                    onChange={(e) => setSelectedBlockId(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white rounded-xl px-4 py-3 font-medium outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none"
                  >
                    <option value="" disabled>Select Block...</option>
                    {blocks
                      .filter(b => {
                        const year = b.academic_year ? Number(b.academic_year) : getCurrentAcademicYear();
                        return year === selectedYear;
                      })
                      .map(b => (
                        <option key={b.id} value={b.id}>{b.title}</option>
                      ))}
                  </select>
                </div>
              </div>
              
              <div className="mb-6">
                <label className="block w-full p-6 border-2 border-dashed border-blue-200 dark:border-blue-900/60 rounded-2xl flex flex-col items-center justify-center bg-blue-50/50 dark:bg-blue-950/20 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer group">
                  <input 
                    type="file" 
                    accept=".csv,.html,.txt,.xls,.xlsx"
                    className="hidden"
                    onChange={handleFileUpload} 
                  />
                  <Database className="w-8 h-8 text-blue-400 group-hover:text-blue-500 mb-2 transition-colors" />
                  <span className="font-bold text-blue-700 dark:text-blue-300">Select an Export File</span>
                  <span className="text-xs text-blue-500 dark:text-blue-400 mt-1 font-medium">Supports CSV, HTML, or raw text exports</span>
                </label>
              </div>

              <div className="flex items-center gap-4 my-6">
                <div className="h-px bg-slate-100 dark:bg-slate-800 flex-1" />
                <span className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">or paste text</span>
                <div className="h-px bg-slate-100 dark:bg-slate-800 flex-1" />
              </div>

              <textarea
                value={pasteContent}
                onChange={(e) => setPasteContent(e.target.value)}
                placeholder="Paste raw New Innovations export text here..."
                className="w-full h-40 p-4 bg-slate-50 dark:bg-slate-800 border-2 border-slate-100 dark:border-slate-700 rounded-2xl focus:border-blue-500 focus:ring-0 transition-all font-mono text-xs text-slate-800 dark:text-white placeholder:text-slate-400"
              />
              
              <button
                onClick={handleSmartPaste}
                disabled={!pasteContent.trim() || loading}
                className="w-full mt-6 py-4 bg-blue-600 text-white rounded-2xl font-black flex items-center justify-center gap-2 hover:bg-blue-700 transition-all disabled:opacity-50 shadow-xl shadow-blue-100 dark:shadow-none"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />}
                Analyze Text Content
              </button>
            </CollapsibleAdminBox>
          </div>

          <div className="space-y-4">
            <CollapsibleAdminBox
              storageKey="attendance_matched"
              bodyClassName="p-6 sm:p-8 min-h-[340px] flex flex-col"
              title={
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-xl">
                    <Users className="w-5 h-5" />
                  </div>
                  <h3 className="text-xl font-black text-slate-800 dark:text-white">Matched Credits ({parsedData.filter(p=>p.matched).length})</h3>
                </div>
              }
              headerRight={
                parsedData.some(p => p.matched) ? (
                  <button
                    onClick={saveAttendance}
                    disabled={saving}
                    className="px-6 py-2 bg-emerald-600 text-white rounded-xl font-black text-sm flex items-center gap-2 hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 dark:shadow-none"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    Confirm Bulk Save
                  </button>
                ) : undefined
              }
            >

              <div className="flex-1 overflow-y-auto space-y-2 pr-2 scrollbar-hide">
                {parsedData.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-slate-300 dark:text-slate-600 text-center px-4">
                    <Clipboard className="w-12 h-12 mb-2 opacity-10" />
                    <p className="font-bold text-slate-400 dark:text-slate-500">Waiting for data...</p>
                    {parseNotice && (
                      <p className="mt-2 text-xs font-medium text-amber-600 dark:text-amber-400 max-w-md">{parseNotice}</p>
                    )}
                  </div>
                ) : (
                  parsedData.map((person, idx) => (
                    <div 
                      key={idx} 
                      className={`p-4 rounded-2xl border flex items-center justify-between ${person.matched ? 'bg-emerald-50/50 dark:bg-emerald-950/30 border-emerald-100 dark:border-emerald-900/40' : 'bg-red-50/50 dark:bg-red-950/30 border-red-100 dark:border-red-900/40'}`}
                    >
                      <div className="flex flex-col">
                        <span className={`font-bold ${person.matched ? 'text-emerald-900 dark:text-emerald-200' : 'text-red-900 dark:text-red-200'}`}>{person.name}</span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase truncate max-w-[200px]">{person.raw}</span>
                      </div>
                      {person.matched ? (
                        <Check className="w-5 h-5 text-emerald-500" />
                      ) : (
                        <AlertTriangle className="w-5 h-5 text-red-500" />
                      )}
                    </div>
                  ))
                )}
              </div>
            </CollapsibleAdminBox>
          </div>
        </div>
      ) : activeTab === 'manual' ? (
        /* Manual Point Award Form */
        <CollapsibleAdminBox
          storageKey="attendance_manual"
          className="max-w-3xl mx-auto bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden"
          bodyClassName="p-6 sm:p-8"
          title={
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 rounded-xl">
                <PlusCircle className="w-5 h-5" />
              </div>
              <h3 className="text-xl font-black text-slate-800 dark:text-white">Manually Award Attendance Points</h3>
            </div>
          }
          subtitle="Assign customized attendance credits to one, multiple, or all residents at once."
        >

          {manualSuccessMsg && (
            <div className="mb-6 p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 rounded-2xl flex items-center gap-3 font-bold text-sm">
              <Check className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{manualSuccessMsg}</span>
            </div>
          )}

          <form onSubmit={handleManualSave} className="space-y-6">
            {/* Resident Selection Section */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Select Residents ({selectedEmails.length} selected) <span className="text-red-500">*</span>
                </label>
                
                {/* Quick Selection Action Buttons */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSelectAllFiltered}
                    className="px-3 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-xs font-extrabold transition-all"
                  >
                    {filteredManualRoster.length > 0 && filteredManualRoster.every(r => selectedEmails.includes(r.email))
                      ? 'Deselect Filtered'
                      : 'Select All Filtered'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectByClass('pgy1')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${isClassSelected('pgy1') ? 'bg-blue-600 text-white shadow-xs' : 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60'}`}
                  >
                    {isClassSelected('pgy1') ? '✓' : '+'} PGY-1
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectByClass('pgy2')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${isClassSelected('pgy2') ? 'bg-blue-600 text-white shadow-xs' : 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60'}`}
                  >
                    {isClassSelected('pgy2') ? '✓' : '+'} PGY-2
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectByClass('pgy3')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${isClassSelected('pgy3') ? 'bg-blue-600 text-white shadow-xs' : 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60'}`}
                  >
                    {isClassSelected('pgy3') ? '✓' : '+'} PGY-3
                  </button>
                  {selectedEmails.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedEmails([])}
                      className="px-2.5 py-1 bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/60 rounded-lg text-xs font-bold transition-all"
                    >
                      Clear Selection
                    </button>
                  )}
                </div>
              </div>

              {/* Roster Search Input */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={manualSearch}
                  onChange={(e) => setManualSearch(e.target.value)}
                  placeholder="Search residents by name or class..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white placeholder:text-slate-400 rounded-xl pl-10 pr-4 py-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                />
              </div>

              {/* Scrollable Checkbox List */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-2xl max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-1.5 scrollbar-hide">
                {filteredManualRoster.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400 dark:text-slate-500 font-medium">No residents match your search filter.</div>
                ) : (
                  filteredManualRoster.map(r => {
                    const isSelected = selectedEmails.includes(r.email);
                    return (
                      <div
                        key={r.email}
                        onClick={() => toggleSelectEmail(r.email)}
                        className={`p-3 rounded-xl flex items-center justify-between cursor-pointer transition-all ${
                          isSelected ? 'bg-blue-50 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/80 shadow-xs' : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {}}
                            className="w-4 h-4 text-blue-600 rounded border-slate-300 dark:border-slate-600 focus:ring-blue-500 pointer-events-none"
                          />
                          <div className="flex flex-col">
                            <span className="font-bold text-slate-800 dark:text-white text-sm">{r.full_name}</span>
                            <span className="text-[11px] text-slate-400 dark:text-slate-400 font-medium">{r.email}</span>
                          </div>
                        </div>

                        {r.class_label && (
                          <span className="text-[11px] font-extrabold px-2.5 py-1 rounded-lg bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                            {r.class_label}
                          </span>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                  Academic Year <span className="text-red-500">*</span>
                </label>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white rounded-2xl px-4 py-3.5 font-semibold outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none"
                >
                  {getAvailableAcademicYears().map(year => (
                    <option key={year} value={year}>{formatAcademicYear(year)}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                  Target Block <span className="text-red-500">*</span>
                </label>
                <select
                  value={selectedBlockId}
                  onChange={(e) => setSelectedBlockId(e.target.value)}
                  required
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white rounded-2xl px-4 py-3.5 font-semibold outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none"
                >
                  <option value="" disabled>Select Block...</option>
                  {blocks
                    .filter(b => {
                      const year = b.academic_year ? Number(b.academic_year) : getCurrentAcademicYear();
                      return year === selectedYear;
                    })
                    .map(b => (
                      <option key={b.id} value={b.id}>{b.title}</option>
                    ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                  Points / Credits Per Resident <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={manualPoints}
                  onChange={(e) => setManualPoints(Math.max(1, parseInt(e.target.value) || 1))}
                  required
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white rounded-2xl px-4 py-3.5 font-semibold outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                  Award Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  required
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white rounded-2xl px-4 py-3.5 font-semibold outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2 flex items-center justify-between">
                <span>Description / Note</span>
                <span className="text-slate-400 font-normal normal-case text-xs">(Optional)</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={manualDescription}
                  onChange={(e) => setManualDescription(e.target.value)}
                  placeholder="e.g. Simulation Lab Credit, Noon Conference Makeup, Chief Award..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white placeholder:text-slate-400 rounded-2xl px-4 py-3.5 font-medium outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={manualSaving || selectedEmails.length === 0 || !selectedBlockId}
              className="w-full py-4 bg-blue-600 text-white rounded-2xl font-black flex items-center justify-center gap-2 hover:bg-blue-700 transition-all disabled:opacity-50 shadow-xl shadow-blue-100 dark:shadow-none"
            >
              {manualSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
              {selectedEmails.length > 0
                ? `Award Points to ${selectedEmails.length} Resident${selectedEmails.length > 1 ? 's' : ''}`
                : 'Select Residents to Award Points'}
            </button>
          </form>
        </CollapsibleAdminBox>
      ) : (
        /* History & Point Editor Tab */
        <CollapsibleAdminBox
          storageKey="attendance_history"
          bodyClassName="p-6 sm:p-8 space-y-6"
          title={
            <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
              <History className="w-5 h-5 text-purple-600 dark:text-purple-400" />
              Attendance Log &amp; Point Editor
            </h3>
          }
          subtitle="View, adjust points, or remove individual attendance records"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter by name, topic, date..."
                  value={historySearch}
                  onChange={e => setHistorySearch(e.target.value)}
                  className="pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-white outline-none w-64"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowGraduates(!showGraduates)}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                  showGraduates
                    ? 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                    : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                🎓 {showGraduates ? 'Hide Graduates' : 'Show Graduates'}
              </button>

              <button
                type="button"
                onClick={() => handleExportAttendanceCsv(historyRecords)}
                disabled={loadingHistory || historyRecords.length === 0}
                className="px-3 py-2 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-300 transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                title="Download attendance log CSV for New Innovations reconciliation"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
              <button
                type="button"
                onClick={fetchAttendanceHistory}
                disabled={loadingHistory}
                className="px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
              >
                {loadingHistory ? <Loader2 className="w-4 h-4 animate-spin" /> : '↻ Refresh'}
              </button>
            </div>
          </div>

          {loadingHistory ? (
            <div className="py-20 text-center text-slate-400 flex flex-col items-center justify-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
              <p className="text-xs font-bold uppercase tracking-wider">Loading attendance records...</p>
            </div>
          ) : (() => {
            const gradEmails = new Set(
              roster.filter(r => r.status === 'graduated' || (r.class_label && r.class_label.toLowerCase().includes('graduat'))).map(r => r.email?.toLowerCase()).filter(Boolean)
            );

            const filtered = historyRecords.filter(a => {
              if (!showGraduates && a.resident_email && gradEmails.has(a.resident_email.toLowerCase())) {
                return false;
              }
              if (!historySearch.trim()) return true;
              const q = historySearch.toLowerCase();
              return (
                (a.resident_name && a.resident_name.toLowerCase().includes(q)) ||
                (a.resident_email && a.resident_email.toLowerCase().includes(q)) ||
                (a.topic && a.topic.toLowerCase().includes(q)) ||
                (a.date && a.date.includes(q))
              );
            });

            if (filtered.length === 0) {
              return (
                <div className="py-16 text-center text-slate-400 dark:text-slate-500 font-bold text-sm bg-slate-50 dark:bg-slate-800/40 rounded-2xl">
                  No attendance records found matching filters.
                </div>
              );
            }

            return (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[600px] overflow-y-auto">
                {filtered.map((att: any) => {
                  const isGrad = att.resident_email && gradEmails.has(att.resident_email.toLowerCase());
                  const pts = att.points ?? 1;

                  return (
                    <div key={att.id} className="py-3.5 px-2 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-xl transition-colors">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-slate-800 dark:text-white truncate">
                            {att.resident_name || att.resident_email}
                          </span>
                          {isGrad && (
                            <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300">
                              Graduated
                            </span>
                          )}
                          <span className="text-xs text-slate-400 dark:text-slate-500 font-medium">
                            · {att.date || 'No Date'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {att.topic}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {historyEditingId === att.id ? (
                          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                            <input
                              type="number"
                              min="0"
                              value={historyEditingPoints}
                              onChange={e => setHistoryEditingPoints(Number(e.target.value))}
                              className="w-16 px-2 py-1 text-xs font-black rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-white outline-none"
                            />
                            <button
                              disabled={historySaving}
                              onClick={() => handleEditHistoryPoints(att.id)}
                              className="px-2.5 py-1 text-xs font-black bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                            >
                              {historySaving ? '...' : 'Save'}
                            </button>
                            <button
                              onClick={() => setHistoryEditingId(null)}
                              className="px-2 py-1 text-xs font-bold text-slate-400 hover:text-slate-600"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <span className="text-xs font-black px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                              {pts} pt{pts !== 1 ? 's' : ''}
                            </span>
                            <button
                              onClick={() => { setHistoryEditingId(att.id); setHistoryEditingPoints(pts); }}
                              title="Edit Points"
                              className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteHistory(att.id)}
                              title="Delete Record"
                              className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </CollapsibleAdminBox>
      )}
    </div>
  );
}
