(function () {
  function shouldShowQuestion(q) {
    if (!q.show_if_id || !q.show_if_value) return true;
    const parentValue = ANSWERS[q.show_if_id];
    if (parentValue === undefined || parentValue === null || parentValue === '') return false;
    const expectedValue = String(q.show_if_value).trim();
    const actualValue = String(parentValue);
    if (expectedValue.startsWith('!')) {
      return actualValue !== expectedValue.slice(1);
    }
    return actualValue === expectedValue;
  }

  function clearQuestionInputs(q) {
    if (q.type === 'chem_lookup') {
      clearChemLookupResult(q.id);
    }
    const wrapper = document.getElementById('question-wrapper-' + q.id);
    if (wrapper) {
      wrapper.querySelectorAll('input, select, textarea').forEach(el => {
        if (el.type === 'radio' || el.type === 'checkbox') el.checked = false;
        else el.value = '';
      });
    }
    delete ANSWERS[q.id];
    if (q.type === 'recurring_cost_calculator') {
      const ids = getRecurringCostIds(q.id);
      delete ANSWERS[ids.columnTypeId];
      delete ANSWERS[ids.columnNameId];
      delete ANSWERS[q.id + '_run'];
      delete ANSWERS[q.id + '_flow'];
      delete ANSWERS[q.id + '_normal_phase_solvent_entries'];
      delete ANSWERS[q.id + '_reverse_phase_solvent_entries'];
      delete ANSWERS[q.id + '_solvent_entries'];
      delete ANSWERS[q.id + '_modifier_entries'];
      delete ANSWERS[q.id + '_buffer_entries'];
      delete ANSWERS[q.id + '_total'];
      RECURRING_MIXES[q.id] = { solvents: [], normalPhaseSolvents: [], reversePhaseSolvents: [], modifiers: [], buffers: [] };
    }
    if (q.type === 'equipment_checklist') {
      delete ANSWERS[q.id + '_items'];
      delete ANSWERS[q.id + '_other_items'];
      delete ANSWERS[q.id + '_total'];
      delete ANSWERS[q.id];
    }
    if (q.type === 'column_selector') {
      const ids = getColumnSelectorIds(q.id);
      delete ANSWERS[ids.columnTypeId];
      delete ANSWERS[ids.columnNameId];
      delete ANSWERS[ids.totalId];
    }
    if (q.type === 'equipment_dropdown') {
      const ids = getEquipmentDropdownIds(q.id);
      delete ANSWERS[q.id];
      delete ANSWERS[q.id + '_name'];
      delete ANSWERS[q.id + '_type'];
      delete ANSWERS[ids.typeId];
      delete ANSWERS[ids.nameId];
      delete ANSWERS[q.id + '_total'];
    }
    if (q.type === 'chem_lookup') {
      delete ANSWERS[q.id + '_name'];
      delete ANSWERS[q.id + '_price'];
      delete ANSWERS[q.id + '_grams'];
      delete ANSWERS[q.id + '_total'];
      delete ANSWERS[q.id + '_link'];
    }
  }

  function updateConditionalVisibility() {
    const area = QUESTION_AREAS[currentTab];
    if (!area) return;
    getQuestionsForCurrentView(area).forEach(q => {
      if (!q.show_if_id || !q.show_if_value) return;
      const wrapper = document.getElementById('question-wrapper-' + q.id);
      if (!wrapper) return;
      const visible = shouldShowQuestion(q);
      wrapper.classList.toggle('hidden', !visible);
      if (!visible) {
        clearQuestionInputs(q);
      }
    });
    checkFormValidity();
  }

  function isQuestionAnswered(q, val) {
    if (q.type === 'dropdown' || q.type === 'csv_dropdown') {
      return Boolean(val && val !== '');
    }
    if (q.type === 'boolean') {
      return val === 'true' || val === 'false';
    }
    if (q.type === 'number' || q.type === 'chem_lookup' || q.type === 'recurring_cost_calculator' || q.type === 'column_selector' || q.type === 'equipment_dropdown' || q.type === 'equipment_checklist') {
      return val !== undefined && val !== '' && !isNaN(Number(val));
    }
    if (q.type === 'text') {
      return Boolean(val && val.trim());
    }
    return Boolean(val);
  }

  function checkFormValidity() {
    const missingFields = [];
    for (const area of QUESTION_AREAS) {
      for (const q of area.questions) {
        if (q.type === 'label') continue;
        if (ANALYSIS_MODE === 'routine' && q.id === 'aux_pretreat_omics') continue;
        if (!shouldShowQuestion(q)) continue;
        const wrapper = document.getElementById('question-wrapper-' + q.id);
        if (wrapper && wrapper.classList.contains('hidden')) continue;
        if (!q.required) continue;
        if (!isQuestionAnswered(q, ANSWERS[q.id])) {
          missingFields.push(`• ${area.title}: ${q.text || q.id}`);
        }
      }
    }
    const allValid = missingFields.length === 0;
    const submitBtn = document.getElementById('submit-btn');
    const submitWrap = document.getElementById('submit-tooltip-wrap');
    if (submitBtn) submitBtn.disabled = !allValid;
    if (submitWrap) {
      if (allValid) {
        submitWrap.removeAttribute('data-tooltip');
        submitWrap.classList.remove('has-missing');
      } else {
        submitWrap.setAttribute('data-tooltip', `Missing required fields (${missingFields.length}):\n${missingFields.join('\n')}`);
        submitWrap.classList.add('has-missing');
      }
    }
    return allValid;
  }

  document.addEventListener('input', function (e) {
    const el = e.target;
    if (el && el.id) {
      ANSWERS[el.id] = el.value;
    }
    updateConditionalVisibility();
    if (typeof window.deriveProgrammaticAnswers === 'function') window.deriveProgrammaticAnswers(ANSWERS);
    checkFormValidity();
    if (typeof window.updateHazardScore === 'function') window.updateHazardScore();
    if (typeof window.updateCurrentSectionScore === 'function') window.updateCurrentSectionScore();
  });

  document.addEventListener('change', function () {
    updateConditionalVisibility();
    if (typeof window.deriveProgrammaticAnswers === 'function') window.deriveProgrammaticAnswers(ANSWERS);
    checkFormValidity();
    if (typeof window.updateHazardScore === 'function') window.updateHazardScore();
    if (typeof window.updateCurrentSectionScore === 'function') window.updateCurrentSectionScore();
  });

  document.addEventListener('DOMContentLoaded', function () {
    const prevBtn = document.getElementById('prev-btn');
    const nextBtn = document.getElementById('next-btn');
    const submitBtn = document.getElementById('submit-btn');

    if (prevBtn) prevBtn.addEventListener('click', () => navigateView(-1));
    if (nextBtn) nextBtn.addEventListener('click', () => navigateView(1));
    if (submitBtn) {
      submitBtn.addEventListener('click', function () {
        if (!checkFormValidity()) return;
        document.querySelector('main').classList.add('hidden');
        document.getElementById('results-section').classList.remove('hidden');
        const scores = calculateScores(QUESTION_AREAS, ANSWERS, ANALYSIS_MODE);
        renderEquipmentPriceSummary();
        renderResultsGraphic(scores);
      });
    }
  });

  Object.defineProperties(window, {
    shouldShowQuestion: { value: shouldShowQuestion, configurable: true },
    clearQuestionInputs: { value: clearQuestionInputs, configurable: true },
    updateConditionalVisibility: { value: updateConditionalVisibility, configurable: true },
    checkFormValidity: { value: checkFormValidity, configurable: true }
  });
}());
