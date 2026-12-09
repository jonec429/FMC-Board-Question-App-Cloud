const fs = require('fs');
const PDFParser = require('pdf2json');

const SUSPENDED_HYPHEN_FOLLOWERS = new Set([
  'and', 'or', 'to', 'by', 'of', 'in', 'for', 'with', 'vs', 'versus', 'nor', 'but',
]);

function normalizeUnicode(s) {
  if (!s) return '';
  return s
    .replace(/\ufb00/g, 'ff')
    .replace(/\ufb01/g, 'fi')
    .replace(/\ufb02/g, 'fl')
    .replace(/\ufb03/g, 'ffi')
    .replace(/\ufb04/g, 'ffl')
    .replace(/\uf0b3/g, '≥')
    .replace(/\uf0a3/g, '≤')
    .replace(/\uf0b1/g, '±')
    .replace(/\uf0b0/g, '°')
    .replace(/\uf02e+/g, ' ')
    .replace(/\u00A0/g, ' ');
}

function repairText(raw, { isExplanation = false } = {}) {
  if (!raw) return '';
  let s = normalizeUnicode(raw.replace(/\r\n/g, '\n'));

  // Collapse single line wraps inside paragraphs, preserve double newlines
  s = s
    .split(/\n{2,}/)
    .map(para => para.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n\n');

  // Restore any dropped Greek letters (α, β, μ) if present
  s = s.replace(/(^|[\s(])-blocker(s?)\b/g, '$1β-blocker$2');
  s = s.replace(/(^|[\s(])-agonist(s?)\b/g, '$1β-agonist$2');
  s = s.replace(/(^|[\s(])-lactam(ase)?(s?)\b/g, '$1β-lactam$2$3');
  s = s.replace(/(^|[\s(])-carotene\b/g, '$1β-carotene');
  s = s.replace(/(^|[\s(])-thalassemia\b/g, '$1β-thalassemia');
  s = s.replace(/(^|[\s(])-fetoprotein\b/g, '$1α-fetoprotein');
  s = s.replace(/(\.\s+|\b)1-Antitrypsin\b/g, '$1α1-Antitrypsin');
  s = s.replace(/\b1-antitrypsin\b/g, 'α1-antitrypsin');
  s = s.replace(/\b- and β-thalassemia\b/g, 'α- and β-thalassemia');

  // Fix superscripts in units if spaces slipped in
  s = s.replace(/\bkg\/m2\s+\./g, 'kg/m2.');
  s = s.replace(/\bkg\/m(?!2|²|\d)/g, 'kg/m2');
  s = s.replace(/(\d+)\/mm(?!3|³|\d|Hg|\s*Hg)/g, '$1/mm3');
  s = s.replace(/\bmL\/min\/1\.73\s*m(?!2|²|\d)/g, 'mL/min/1.73 m2');

  // Rejoin PDF line-wrap hyphens
  s = s.replace(/\bC\s+-reactive\b/g, 'C-reactive');
  s = s.replace(/\b([A-Za-z0-9]+)-\s+([A-Za-z0-9]+)/g, (match, left, right) => {
    if (SUSPENDED_HYPHEN_FOLLOWERS.has(right.toLowerCase())) return match;
    // Keep spaces after en-dash/hyphen ranges like "2– 3" -> "2–3" or "x- ray" -> "x-ray"
    if (/^\d+$/.test(left) && /^\d+$/.test(right)) return `${left}-${right}`;
    if (/^[A-Za-z]{1,}$/.test(left) && /^[A-Za-z]{2,}$/.test(right)) return `${left}-${right}`;
    return match;
  });

  if (!isExplanation) {
    // Reformat standalone question-level lead-ins cleanly
    s = s.replace(/\n{3,}/g, '\n\n');
  }

  return s.trim();
}

function parsePDFPages(pdfPath) {
  return new Promise((resolve, reject) => {
    const pdfParser = new PDFParser();
    pdfParser.on('pdfParser_dataError', errData => reject(errData.parserError));
    pdfParser.on('pdfParser_dataReady', pdfData => {
      const pages = pdfData.Pages.map((page, pageIdx) => {
        let lastY = -1;
        let pageText = '';
        page.Texts.forEach(t => {
          let str = '';
          try {
            str = decodeURIComponent(t.R[0].T);
          } catch (e) {
            str = t.R[0].T;
          }
          if (lastY !== -1) {
            const dy = Math.abs(t.y - lastY);
            if (dy > 1.35) {
              pageText += '\n\n';
            } else if (dy > 0.45) {
              pageText += '\n';
            }
          }
          pageText += str;
          lastY = t.y;
        });
        return { pageNum: pageIdx + 1, text: pageText };
      });
      resolve(pages);
    });
    pdfParser.loadPDF(pdfPath);
  });
}

async function run() {
  const mcPages = await parsePDFPages('data/ITEs/2026ITEMultChoice.pdf');
  const critPages = await parsePDFPages('data/ITEs/2026ITECritique.pdf');

  // Skip page 1 (cover page) of Multiple Choice
  let mcText = mcPages.slice(1).map(p => p.text).join('\n\n');
  mcText = mcText.replace(/American Board of\s*Family Medicine.*All rights reserved\./gi, '');
  mcText = mcText.replace(/2026 IN-TRAINING EXAMINATION/gi, '');

  // Ensure question 1 starts cleanly
  mcText = '\n' + mcText.trim();

  // Split by question numbers 1..200 strictly in sequence
  const questions = {};
  let cursor = 0;
  for (let qNum = 1; qNum <= 200; qNum++) {
    const startRegex = new RegExp(`(?:^|\\n)\\s*${qNum}\\.\\s+`);
    const slice = mcText.slice(cursor);
    const startMatch = slice.match(startRegex);
    if (!startMatch) {
      throw new Error(`Could not find start of MC Question ${qNum}`);
    }
    const contentStart = cursor + startMatch.index + startMatch[0].length;
    let contentEnd = mcText.length;
    if (qNum < 200) {
      const nextRegex = new RegExp(`\\n\\s*${qNum + 1}\\.\\s+`);
      const nextMatch = mcText.slice(contentStart).match(nextRegex);
      if (!nextMatch) {
        throw new Error(`Could not find start of MC Question ${qNum + 1} after ${qNum}`);
      }
      contentEnd = contentStart + nextMatch.index;
    }
    const block = mcText.slice(contentStart, contentEnd).trim();
    cursor = contentEnd;

    // Extract options A) .. E)
    const optLetters = ['A', 'B', 'C', 'D', 'E'];
    let lastOptIdx = -1;
    const options = [];
    for (let j = optLetters.length - 1; j >= 0; j--) {
      const letter = optLetters[j];
      const optRegex = new RegExp(`(?:^|\\n)\\s*${letter}\\)\\s+`, 'g');
      let match;
      let foundIdx = -1;
      // Search in portion before lastOptIdx (or full block)
      const searchZone = lastOptIdx === -1 ? block : block.slice(0, lastOptIdx);
      while ((match = optRegex.exec(searchZone)) !== null) {
        foundIdx = match.index + (match[0].startsWith('\n') ? 1 : 0);
      }
      if (foundIdx !== -1) {
        const rawOpt = lastOptIdx === -1 ? block.slice(foundIdx) : block.slice(foundIdx, lastOptIdx);
        options.unshift(repairText(rawOpt, { isExplanation: false }));
        lastOptIdx = foundIdx;
      }
    }

    if (lastOptIdx === -1 || options.length < 4) {
      throw new Error(`Failed to extract options for Q${qNum}: found ${options.length}`);
    }

    let stem = repairText(block.slice(0, lastOptIdx), { isExplanation: false });

    // Append clinical image HTML for Q16 and Q133
    if (qNum === 16) {
      stem += '\n\n<div style="display:flex; flex-direction:column; gap: 1rem;"><img src="/images/2026/page_9_img_1.jpg" alt="Clinical Image 1" style="max-width: 100%; border-radius: 8px; margin-top: 1rem;" /><img src="/images/2026/page_9_img_2.jpg" alt="Clinical Image 2" style="max-width: 100%; border-radius: 8px; margin-top: 1rem;" /></div>';
    } else if (qNum === 133) {
      stem += '\n\n<div style="display:flex; flex-direction:column; gap: 1rem;"><img src="/images/2026/page_55_img_1.jpg" alt="Clinical Image" style="max-width: 100%; border-radius: 8px; margin-top: 1rem;" /></div>';
    }

    questions[qNum] = {
      id: qNum,
      year: 2026,
      question: stem,
      options,
      answer: null,
      explanation: null,
      references: null,
    };
  }

  // Parse critiques (Pages 2..201 correspond to Item 1..200)
  for (let qNum = 1; qNum <= 200; qNum++) {
    let pageText = critPages[qNum]?.text || '';
    pageText = pageText.replace(/2026 ITE RATIONALE BOOK\s*[-–]\s*PAGE\s*\d+/gi, '').trim();
    const ansMatch = pageText.match(new RegExp(`Item\\s*${qNum}\\s+ANSWER:\\s*([A-E])`, 'i'));
    if (!ansMatch) {
      throw new Error(`Could not find Item ${qNum} ANSWER on critique page ${qNum + 1}`);
    }
    questions[qNum].answer = ansMatch[1].toUpperCase();
    let body = pageText.slice(ansMatch.index + ansMatch[0].length).trim();

    const refMatch = body.match(/\n\s*References?\s*\n/i) || body.match(/\n\s*References?\b/i);
    if (refMatch) {
      const expRaw = body.slice(0, refMatch.index).trim();
      const refRaw = body.slice(refMatch.index + refMatch[0].length).trim();
      questions[qNum].explanation = repairText(expRaw, { isExplanation: true });
      questions[qNum].references = normalizeUnicode(refRaw).replace(/\s+/g, ' ').trim();
    } else {
      questions[qNum].explanation = repairText(body, { isExplanation: true });
      questions[qNum].references = '';
    }
  }

  // Validation checks
  const issues = [];
  for (let qNum = 1; qNum <= 200; qNum++) {
    const q = questions[qNum];
    if (!q.question || q.question.length < 40) issues.push(`Q${qNum} short question`);
    if (q.options.length < 4 || q.options.length > 5) issues.push(`Q${qNum} options=${q.options.length}`);
    const ansIdx = q.answer ? q.answer.charCodeAt(0) - 65 : -1;
    if (ansIdx < 0 || ansIdx >= q.options.length) issues.push(`Q${qNum} invalid answer=${q.answer}`);
    if (!q.explanation || q.explanation.length < 80) issues.push(`Q${qNum} short explanation`);
    if (/[\uf000-\uf0ff\ufb00-\ufb06]/.test(q.question + q.explanation + q.options.join(''))) {
      issues.push(`Q${qNum} has residual PUA/ligature chars`);
    }
  }

  fs.writeFileSync('data/ITEs/parsed_2026.json', JSON.stringify(questions, null, 2), 'utf8');
  console.log('Saved 200 questions to data/ITEs/parsed_2026.json');
  console.log('Validation issues:', issues.length, issues);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
