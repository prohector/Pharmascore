(function () {
  const state = {
    files: [],
    rows: [],
    questions: []
  };

  function getElement(id) {
    return document.getElementById(id);
  }

  function setStatus(message) {
    const status = getElement('csv-verify-status');
    if (status) status.textContent = message;
  }

  function renderResults() {
    const container = getElement('csv-verify-results');
    if (!container) return;
    if (!state.rows.length) {
      container.innerHTML = '';
      return;
    }

    const questionHeaders = state.questions.map(question => `<th title="${escapeHtml(question.id)}">${escapeHtml(question.text)}</th>`).join('');
    container.innerHTML = `
      <table>
        <thead><tr><th>File</th><th>Run</th><th>Status</th><th>Confidence</th><th>Details</th>${questionHeaders}</tr></thead>
        <tbody>
          ${state.rows.map(row => `
            <tr>
              <td>${escapeHtml(row.file)}</td>
              <td>${row.run}</td>
              <td>${escapeHtml(row.status)}</td>
              <td>${escapeHtml(row.confidence || '')}</td>
              <td>${escapeHtml(row.error || (row.unfilled.length ? `Unfilled: ${row.unfilled.join(', ')}` : ''))}</td>
              ${state.questions.map(question => `
                <td>
                  ${escapeHtml(row.readableAnswers[question.id] || '')}
                  ${row.unverifiedNumericAnswers.includes(question.id)
                    ? '<span class="unverified-answer-indicator">Unverified: Value not found in PDF</span>'
                    : ''}
                </td>
              `).join('')}
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  function addPendingRow(file, run) {
    const row = {
      file, run, status: 'Running', confidence: '',
      unfilled: [], answers: {}, readableAnswers: makeReadableAnswers({}),
      unverifiedNumericAnswers: [], error: ''
    };
    state.rows.push(row);
    renderResults();
    return row;
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function questionnaireForVerification() {
    if (!Array.isArray(window.QUESTION_AREAS) || !window.QUESTION_AREAS.length) {
      throw new Error('The questionnaire is still loading. Please wait and try again.');
    }
    if (typeof window.buildQuestionnaireJson !== 'function') {
      throw new Error('The questionnaire export module is not ready. Please reload the page.');
    }
    const questionnaire = window.buildQuestionnaireJson();
    state.questions = questionnaire.questions || [];
    return questionnaire;
  }

  function parseJson(value) {
    if (typeof value !== 'string' || !value.trim()) return value;
    try { return JSON.parse(value); } catch { return value; }
  }

  function isEmptyValue(value) {
    return value === null || value === undefined || String(value).trim() === '';
  }

  function readableValue(value, emptyFallback = '-') {
    if (isEmptyValue(value)) return emptyFallback;
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    if (Array.isArray(value)) {
      const parts = value.map(item => readableValue(item, '')).filter(Boolean);
      return parts.length ? parts.join('; ') : emptyFallback;
    }
    if (typeof value === 'object') {
      const parts = Object.entries(value)
        .filter(([, item]) => !isEmptyValue(item))
        .map(([key, item]) => `${key}: ${readableValue(item, '')}`);
      return parts.length ? parts.join('; ') : emptyFallback;
    }
    return String(value).trim();
  }

  function formatChecklistAnswer(question, answers) {
    const id = question.id;
    const isAux = String(id).startsWith('aux_pretreat_');
    const emptyFallback = isAux ? 'None' : '-';
    const rawItems = parseJson(answers[`${id}_items`] ?? answers[id]);
    const rawOther = parseJson(answers[`${id}_other_items`]);

    const itemsList = Array.isArray(rawItems) ? rawItems : [];
    const otherList = Array.isArray(rawOther) ? rawOther : [];
    const seen = new Set();
    const formatted = [];

    itemsList.forEach(item => {
      if (isEmptyValue(item)) return;
      if (typeof item === 'string') {
        const name = item.trim();
        if (!name || name.toLowerCase() === 'none') return;
        const key = name.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          formatted.push(name);
        }
        return;
      }
      if (typeof item === 'object') {
        const name = String(item.name || '').trim();
        if (!name || name.toLowerCase() === 'none') return;
        const key = name.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          const amount = Number(item.amount);
          formatted.push(Number.isFinite(amount) && amount > 0 && String(id).startsWith('sample_pretreat_')
            ? `${name} (${amount})`
            : name);
        }
      }
    });

    otherList.forEach(item => {
      const name = String((item && item.name) || item || '').trim();
      if (!name || name.toLowerCase() === 'none') return;
      const key = name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        formatted.push(`Other (specify): ${name}`);
      }
    });

    return formatted.length ? formatted.join('; ') : emptyFallback;
  }

  function formatRecurringCostAnswer(question, answers) {
    const id = question.id;
    const value = answers[id];
    const structured = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    const mode = structured.gradientMode || answers[`${id}_gradient_mode`] || '';
    const flow = structured.flow ?? structured.gradientFlow ?? answers[`${id}_flow`] ?? answers[`${id}_gradient_flow`];
    const run = structured.run ?? answers[`${id}_run`];
    const normalSolvents = structured.normalPhaseSolvents || parseJson(answers[`${id}_normal_phase_solvent_entries`]) || [];
    const reverseSolvents = structured.reversePhaseSolvents || parseJson(answers[`${id}_reverse_phase_solvent_entries`]) || [];
    const buffers = structured.buffers || parseJson(answers[`${id}_buffer_entries`]) || [];
    const modifiers = structured.modifiers || parseJson(answers[`${id}_modifier_entries`]) || [];

    const solventParts = [...normalSolvents, ...reverseSolvents]
      .filter(entry => entry && entry.name)
      .map(entry => {
        const pct = Number(entry.percent);
        return mode !== 'gradient' && Number.isFinite(pct) && pct > 0
          ? `${entry.name} (${pct}%)`
          : String(entry.name);
      });

    const additiveParts = [...buffers, ...modifiers]
      .filter(entry => entry && entry.name)
      .map(entry => {
        const amt = Number(entry.amountMgPerL ?? entry.percent);
        return Number.isFinite(amt) && amt > 0
          ? `${entry.name} (${amt} mg/L)`
          : String(entry.name);
      });

    const parts = [];
    if (!isEmptyValue(mode)) parts.push(String(mode));
    if (!isEmptyValue(flow)) parts.push(`${flow} mL/min`);
    if (!isEmptyValue(run)) parts.push(`${run} min`);
    if (solventParts.length) parts.push(solventParts.join(', '));
    if (additiveParts.length) parts.push(additiveParts.join(', '));

    return parts.length ? parts.join(', ') : '-';
  }

  function formatCsvDropdownAnswer(question, value) {
    if (isEmptyValue(value)) return '-';
    const strVal = String(value).trim();
    const options = Array.isArray(window.SAMPLE_ANALYSIS_RESULTS_OPTIONS)
      ? window.SAMPLE_ANALYSIS_RESULTS_OPTIONS
      : [];
    const byName = options.find(item => String(item.sample || '').toLowerCase() === strVal.toLowerCase());
    if (byName) return byName.sample;
    const byDifficulty = options.find(item => String(item.difficulty) === strVal || String(item.value) === strVal);
    return byDifficulty ? byDifficulty.sample : strVal;
  }

  function formatAnswer(question, answers) {
    const id = question.id;
    const value = answers[id];
    if (question.type === 'label') return '';
    if (id === 'green2') {
      return isEmptyValue(value) ? 'automated from tool' : String(value);
    }
    if (question.type === 'equipment_dropdown' || question.type === 'column_selector') {
      const structured = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
      const name = structured.name || answers[`${id}_name`] || (typeof value === 'string' ? value : '');
      return isEmptyValue(name) ? '-' : String(name).trim();
    }
    if (question.type === 'equipment_checklist') {
      return formatChecklistAnswer(question, answers);
    }
    if (question.type === 'recurring_cost_calculator') {
      return formatRecurringCostAnswer(question, answers);
    }
    if (question.type === 'csv_dropdown') {
      return formatCsvDropdownAnswer(question, value);
    }
    if (question.type === 'boolean') {
      if (value === true || value === 'true') return 'Yes';
      if (value === false || value === 'false') return 'No';
      return '-';
    }
    return readableValue(value, '-');
  }

  function makeReadableAnswers(answers) {
    return Object.fromEntries(state.questions.map(question => [question.id, formatAnswer(question, answers)]));
  }

  async function runVerification() {
    const filesInput = getElement('csv-verify-files');
    const files = Array.from(filesInput?.files || []);
    if (!files.length) {
      setStatus('Choose at least one selectable-text PDF.');
      return;
    }
    const runs = Math.min(5, Math.max(1, Number(getElement('csv-verify-runs')?.value) || 1));
    const delay = Math.max(0, Number(getElement('csv-verify-delay')?.value) || 0) * 1000;
    const appSharedSecret = getElement('csv-verify-secret')?.value.trim() || '';
    if (!appSharedSecret) {
      setStatus('Enter the internal verification secret.');
      return;
    }
    const startButton = getElement('csv-verify-start-btn');
    const exportButton = getElement('csv-verify-export-btn');
    if (startButton) startButton.disabled = true;
    if (exportButton) exportButton.disabled = true;
    state.files = files;
    state.rows = [];
    renderResults();

    try {
      const questionnaire = questionnaireForVerification();
      const total = files.length * runs;
      let completed = 0;
      for (const file of files) {
        let text;
        try {
          text = await window.extractPdfText(file);
        } catch (error) {
          for (let run = 1; run <= runs; run += 1) {
            state.rows.push({
              file: file.name, run, status: 'PDF error', confidence: '',
              unfilled: [], answers: {}, readableAnswers: makeReadableAnswers({}),
              unverifiedNumericAnswers: [], error: error.message
            });
            completed += 1;
          }
          renderResults();
          continue;
        }

        for (let run = 1; run <= runs; run += 1) {
          setStatus(`Starting ${completed + 1} of ${total}: ${file.name} (run ${run}/${runs})`);
          const currentRow = addPendingRow(file.name, run);
          try {
            setStatus(`Security check for ${file.name} (run ${run}/${runs})...`);
            const result = await window.requestQuestionnaireFill(text, questionnaire, {
              internalVerification: true,
              appSharedSecret
            });
            if (!result.success) throw new Error(result.error || 'Verification request failed.');
            if (typeof window.normalizeQuestionnaireAnswers === 'function') {
              const normalizedAnswers = window.normalizeQuestionnaireAnswers(result.questionnaire?.answers || result.answers);
              if (result.questionnaire) result.questionnaire.answers = normalizedAnswers;
              else result.answers = normalizedAnswers;
            }
            if (typeof window.deriveProgrammaticAnswers === 'function') {
              result.derivedAnswers = window.deriveProgrammaticAnswers(
                result.questionnaire?.answers || result.answers,
                text,
                result.questionnaire?.recurringMixes || {}
              );
              const derivedIds = new Set(Object.keys(result.derivedAnswers));
              if (Array.isArray(result.unfilled)) result.unfilled = result.unfilled.filter(id => !derivedIds.has(id));
            }
            currentRow.status = 'Success';
            currentRow.confidence = typeof result.confidence === 'object' && result.confidence !== null
              ? JSON.stringify(result.confidence)
              : (result.confidence || '');
            currentRow.methodUsed = result.methodUsed || '';
            currentRow.evidence = result.evidence || {};
            currentRow.unfilled = result.unfilled || [];
            currentRow.answers = result.questionnaire?.answers || {};
            currentRow.unverifiedNumericAnswers = typeof window.checkNumericAnswersAgainstPdf === 'function'
              ? window.checkNumericAnswersAgainstPdf(currentRow.answers, text, Object.keys(result.derivedAnswers || {}))
              : [];
            currentRow.readableAnswers = makeReadableAnswers(currentRow.answers);
            console.groupCollapsed(`[PharmaScore verification] ${file.name} — run ${run}: full LLM response JSON`);
            console.log(JSON.stringify(result.llmResponse || {
              method_used: currentRow.methodUsed,
              answers: currentRow.answers,
              evidence: currentRow.evidence,
              confidence: result.confidence,
              unfilled: currentRow.unfilled
            }, null, 2));
            console.groupEnd();
            setStatus(`Completed ${completed + 1} of ${total}: ${file.name} (run ${run}/${runs})`);
          } catch (error) {
            currentRow.status = 'Error';
            currentRow.error = error.message;
            setStatus(`Failed ${completed + 1} of ${total}: ${file.name} - ${error.message}`);
          }
          completed += 1;
          renderResults();
          if (run < runs && delay) {
            setStatus(`Waiting before the next request (${Math.ceil(delay / 1000)} seconds)...`);
            await new Promise(resolve => setTimeout(resolve, delay));
          }
        }
      }
      setStatus(`Completed ${completed} verification run${completed === 1 ? '' : 's'}.`);
      if (exportButton) exportButton.disabled = !state.rows.length;
    } catch (error) {
      setStatus(error.message);
    } finally {
      if (startButton) startButton.disabled = false;
    }
  }

  function csvCell(value) {
    const text = typeof value === 'object' ? JSON.stringify(value) : String(value ?? '');
    return `"${text.replace(/"/g, '""')}"`;
  }

  function exportResults() {
    if (!state.rows.length) return;
    const questions = state.questions;
    const headers = ['file', 'run', 'status', 'confidence', 'unfilled', 'error', ...questions.map(question => question.text)];
    const lines = [headers.map(csvCell).join(',')];
    state.rows.forEach(row => {
      lines.push([
        row.file, row.run, row.status, row.confidence,
        row.unfilled.join('; '), row.error,
        ...questions.map(question => {
          const answer = row.readableAnswers[question.id] || '';
          return row.unverifiedNumericAnswers.includes(question.id)
            ? `${answer} (Unverified: Value not found in PDF)`
            : answer;
        })
      ].map(csvCell).join(','));
    });
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pharmascore_verification_${new Date().toISOString().replace(/[:.]/g, '-')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function setup() {
    const panel = getElement('csv-verify-panel');
    const openButton = getElement('csv-verify-open-btn');
    const closeButton = getElement('csv-verify-close-btn');
    if (!panel || !openButton || !closeButton) return;
    openButton.classList.remove('hidden');
    openButton.addEventListener('click', () => {
      panel.classList.remove('hidden');
      panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    closeButton.addEventListener('click', () => panel.classList.add('hidden'));
    getElement('csv-verify-start-btn')?.addEventListener('click', runVerification);
    getElement('csv-verify-export-btn')?.addEventListener('click', exportResults);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setup);
  } else {
    setup();
  }
}());
