(function () {
  function isFixedCostsAreaLocal(area) {
    return !!area && area.title === 'Equipment Fixed Costs';
  }

  function isAnalyticalPerformanceAreaLocal(area) {
    return !!area && area.title === 'Analytical Performance';
  }

  function isAnalyticalConsumablesAreaLocal(area) {
    return !!area && area.title === 'Analytical Consumables';
  }

  function isSamplePretreatmentChecklist(questionId) {
    return String(questionId || '').startsWith('sample_pretreat_');
  }

  function saveCurrentTabAnswers() {
    const area = QUESTION_AREAS[currentTab];
    if (!area) return;
    getQuestionsForCurrentView(area).forEach(q => {
      if (q.type === 'label') return;
      if (q.type === 'boolean') {
        const selected = document.querySelector(`input[name="${q.id}"]:checked`);
        if (selected) ANSWERS[q.id] = selected.value;
        else delete ANSWERS[q.id];
        return;
      }
      if (q.type === 'equipment_checklist') {
        const listEl = document.getElementById(q.id + '_equipment_list');
        const totalEl = document.getElementById(q.id + '_total');
        if (!listEl) return;
        if (typeof window.syncCustomChecklistAnswers === 'function') window.syncCustomChecklistAnswers(q.id);
        const isSamplePretreatment = isSamplePretreatmentChecklist(q.id);
        const selected = Array.from(listEl.querySelectorAll('input[type="checkbox"]')).filter(cb => cb.checked);
        const selectedItems = selected.map(cb => {
          const amountInputId = cb.getAttribute('data-amount-input-id');
          const amountEl = amountInputId ? document.getElementById(amountInputId) : null;
          const amount = amountEl && amountEl.value !== '' ? Number(amountEl.value) : NaN;
          return {
            name: cb.value,
            amount: Number.isFinite(amount) ? amount : 0,
            price: Number(cb.getAttribute('data-price') || 0)
          };
        });
        const hasMissingAmounts = isSamplePretreatment && selectedItems.some(item => !Number.isFinite(item.amount) || item.amount <= 0);
        const total = selectedItems.reduce((sum, item) => sum + (isSamplePretreatment ? item.price * item.amount : item.price), 0);
        if (selectedItems.length) ANSWERS[q.id + '_items'] = JSON.stringify(isSamplePretreatment ? selectedItems.map(item => ({ name: item.name, amount: item.amount })) : selectedItems.map(item => item.name));
        else if (isSamplePretreatment) ANSWERS[q.id + '_items'] = '[]';
        else delete ANSWERS[q.id + '_items'];
        if (selectedItems.length && !hasMissingAmounts) {
          ANSWERS[q.id] = String(total);
          ANSWERS[q.id + '_total'] = total || '';
          if (totalEl) totalEl.value = total || '';
        } else if (isSamplePretreatment && selectedItems.length === 0) {
          ANSWERS[q.id] = '0';
          ANSWERS[q.id + '_total'] = '0';
          if (totalEl) totalEl.value = '0';
        } else {
          delete ANSWERS[q.id];
          delete ANSWERS[q.id + '_total'];
          if (totalEl) totalEl.value = '';
        }
        return;
      }
      if (q.type === 'equipment_dropdown') {
        const equipmentDropdownIds = window.getEquipmentDropdownIds || getEquipmentDropdownIds;
        const ids = equipmentDropdownIds(q.id);
        const typeEl = document.getElementById(ids.typeId);
        const nameEl = document.getElementById(ids.nameId);
        const totalEl = document.getElementById(ids.totalId);
        const isOtherType = !!(typeEl && typeEl.value === '__other__');
        const otherName = isOtherType
          ? (nameEl && nameEl.dataset.otherName) || (document.getElementById(`${q.id}_other_name`)?.value || '')
          : '';
        if (typeEl) ANSWERS[ids.typeId] = typeEl.value;
        if (nameEl) ANSWERS[ids.nameId] = isOtherType ? otherName : (nameEl.value === '__other__' ? (nameEl.dataset.otherName || '') : nameEl.value);
        const selectedOption = nameEl && nameEl.selectedOptions ? nameEl.selectedOptions[0] : null;
        if (isOtherType) {
          ANSWERS[q.id + '_name'] = otherName;
          ANSWERS[q.id] = String(Number(totalEl && totalEl.value || 0));
          ANSWERS[q.id + '_total'] = ANSWERS[q.id];
        } else if (selectedOption) {
          ANSWERS[q.id + '_name'] = selectedOption.value === '__other__' ? (nameEl.dataset.otherName || '') : selectedOption.value;
          ANSWERS[q.id] = String(Number(selectedOption.getAttribute('data-price') || 0));
          if (totalEl) totalEl.value = ANSWERS[q.id];
          ANSWERS[q.id + '_total'] = ANSWERS[q.id];
        } else {
          delete ANSWERS[q.id + '_name'];
          delete ANSWERS[q.id];
          delete ANSWERS[q.id + '_total'];
          if (totalEl) totalEl.value = '';
        }
        return;
      }
      if (q.type === 'solvent_calculator') {
        const totalEl = document.getElementById(q.id + '_total');
        if (totalEl) ANSWERS[q.id] = totalEl.value;
        return;
      }
      if (q.type === 'recurring_cost_calculator') {
        const ids = getRecurringCostIds(q.id);
        const columnTypeEl = document.getElementById(ids.columnTypeId);
        const columnNameEl = document.getElementById(ids.columnNameId);
        const runEl = document.getElementById(q.id + '_run');
        const flowEl = document.getElementById(q.id + '_flow');
        const totalEl = document.getElementById(q.id + '_total');
        const mix = getRecurringMix(q.id);
        if (columnTypeEl) ANSWERS[ids.columnTypeId] = columnTypeEl.value;
        if (columnNameEl) ANSWERS[ids.columnNameId] = columnNameEl.value === '__other__' ? (columnNameEl.dataset.otherName || '') : columnNameEl.value;
        if (runEl) ANSWERS[q.id + '_run'] = runEl.value;
        if (flowEl) ANSWERS[q.id + '_flow'] = flowEl.value;
        const normalPhaseSolvents = mix.normalPhaseSolvents || [];
        const reversePhaseSolvents = mix.reversePhaseSolvents || [];
        const combinedSolvents = [...normalPhaseSolvents, ...reversePhaseSolvents];
        mix.solvents = combinedSolvents;
        ANSWERS[q.id + '_normal_phase_solvent_entries'] = JSON.stringify(normalPhaseSolvents);
        ANSWERS[q.id + '_reverse_phase_solvent_entries'] = JSON.stringify(reversePhaseSolvents);
        ANSWERS[q.id + '_solvent_entries'] = JSON.stringify(combinedSolvents);
        ANSWERS[q.id + '_buffer_entries'] = JSON.stringify(mix.buffers || []);
        ANSWERS[q.id + '_modifier_entries'] = JSON.stringify(mix.modifiers || []);
        ANSWERS[q.id + '_gradient_rows'] = JSON.stringify(mix.gradientRows || []);
        ANSWERS[q.id + '_gradient_mode'] = mix.gradientMode || 'isocratic';
        const gradientFlowEl = document.getElementById(ids.gradientFlowId);
        if (gradientFlowEl) ANSWERS[q.id + '_gradient_flow'] = gradientFlowEl.value;
        if (totalEl) ANSWERS[q.id] = totalEl.value;
        if (totalEl) ANSWERS[q.id + '_total'] = totalEl.value;
        return;
      }
      if (q.type === 'column_selector') {
        const ids = getColumnSelectorIds(q.id);
        const columnTypeEl = document.getElementById(ids.columnTypeId);
        const columnNameEl = document.getElementById(ids.columnNameId);
        const totalEl = document.getElementById(ids.totalId);
        const isOtherType = !!(columnTypeEl && columnTypeEl.value === '__other__');
        const otherName = isOtherType
          ? (columnNameEl && columnNameEl.dataset.otherName) || (document.getElementById(`${q.id}_other_name`)?.value || '')
          : '';
        if (columnTypeEl) ANSWERS[ids.columnTypeId] = columnTypeEl.value;
        if (columnNameEl) ANSWERS[ids.columnNameId] = isOtherType ? otherName : (columnNameEl.value === '__other__' ? (columnNameEl.dataset.otherName || '') : columnNameEl.value);
        if (totalEl) ANSWERS[q.id] = totalEl.value;
        if (totalEl) ANSWERS[q.id + '_total'] = totalEl.value;
        return;
      }
      if (q.type === 'chem_lookup') {
        const nameEl = document.getElementById(q.id + '_name');
        const priceEl = document.getElementById(q.id + '_price');
        const gramsEl = document.getElementById(q.id + '_grams');
        const totalEl = document.getElementById(q.id + '_total');
        const linkEl = document.getElementById(q.id + '_link');
        if (nameEl) ANSWERS[q.id + '_name'] = nameEl.value;
        if (priceEl) ANSWERS[q.id + '_price'] = priceEl.value;
        if (gramsEl) ANSWERS[q.id + '_grams'] = gramsEl.value;
        if (totalEl) ANSWERS[q.id] = totalEl.value;
        if (totalEl) ANSWERS[q.id + '_total'] = totalEl.value;
        if (linkEl) ANSWERS[q.id + '_link'] = linkEl.getAttribute('href') || '';
      } else {
        const el = document.getElementById(q.id);
        if (el) {
          if (q.type === 'number') {
            ANSWERS[q.id] = el.value !== '' ? el.value : '';
          } else {
            ANSWERS[q.id] = el.value;
          }
        }
      }
    });
    if (typeof window.deriveProgrammaticAnswers === 'function') window.deriveProgrammaticAnswers(ANSWERS);
  }

  function restoreCurrentTabAnswers() {
    const area = QUESTION_AREAS[currentTab];
    if (!area) return;
    getQuestionsForCurrentView(area).forEach(q => {
      if (q.type === 'label') return;
      if (q.type === 'boolean') {
        const value = ANSWERS[q.id];
        const trueEl = document.getElementById(q.id + '_true');
        const falseEl = document.getElementById(q.id + '_false');
        if (trueEl) trueEl.checked = value === 'true';
        if (falseEl) falseEl.checked = value === 'false';
        return;
      }
      if (q.type === 'equipment_checklist') {
        const listEl = document.getElementById(q.id + '_equipment_list');
        const totalEl = document.getElementById(q.id + '_total');
        const isSamplePretreatment = isSamplePretreatmentChecklist(q.id);
        if (listEl) {
          let saved = [];
          try { saved = ANSWERS[q.id + '_items'] ? JSON.parse(ANSWERS[q.id + '_items']) : []; } catch (e) { saved = []; }
          let customItems = [];
          try { customItems = ANSWERS[q.id + '_other_items'] ? JSON.parse(ANSWERS[q.id + '_other_items']) : []; } catch { customItems = []; }
          if (typeof window.addChecklistOtherItem === 'function') {
            customItems.forEach(entry => window.addChecklistOtherItem(q.id, entry.name, Number(entry.price || 0), isSamplePretreatment, Number(entry.amount || 1)));
          }
          const builtInNames = new Set(Array.from(listEl.querySelectorAll('input[type="checkbox"]')).map(cb => cb.value.toLowerCase()));
          if (typeof window.addChecklistOtherItem === 'function') {
            saved.filter(entry => entry && typeof entry === 'object' && entry.name && !builtInNames.has(String(entry.name).toLowerCase()))
              .filter(entry => !customItems.some(custom => String(custom.name).toLowerCase() === String(entry.name).toLowerCase()))
              .forEach(entry => window.addChecklistOtherItem(q.id, entry.name, Number(entry.price || 0), isSamplePretreatment));
          }
          const savedAmountsByName = new Map();
          if (isSamplePretreatment) {
            saved.forEach(entry => {
              if (entry && typeof entry === 'object' && entry.name) savedAmountsByName.set(entry.name, Number(entry.amount || 0));
            });
          }
          listEl.querySelectorAll('input[type="checkbox"]').forEach(cb => {
            cb.checked = isSamplePretreatment ? savedAmountsByName.has(cb.value) : saved.includes(cb.value);
            const amountInputId = cb.getAttribute('data-amount-input-id');
            const amountEl = amountInputId ? document.getElementById(amountInputId) : null;
            const amountRow = amountEl ? amountEl.closest('.sample-pretreat-amount-row') : null;
            if (amountRow) amountRow.classList.toggle('hidden', !cb.checked);
            if (amountEl) {
              if (isSamplePretreatment && savedAmountsByName.has(cb.value)) {
                amountEl.value = String(savedAmountsByName.get(cb.value));
              } else {
                amountEl.value = '';
              }
            }
          });
          const checkedCount = Array.from(listEl.querySelectorAll('input[type="checkbox"]:checked')).length + customItems.length;
          if (checkedCount > 0) {
            const panel = document.getElementById(`${q.id}_equipment_panel`);
            const toggle = document.querySelector(`[data-target="${q.id}_equipment_panel"]`);
            if (panel) panel.classList.remove('hidden');
            if (toggle) {
              toggle.classList.add('is-open');
              toggle.setAttribute('aria-expanded', 'true');
            }
          }
        }
        if (totalEl && ANSWERS[q.id + '_total'] !== undefined) totalEl.value = ANSWERS[q.id + '_total'];
        if (typeof window.updateEquipmentChecklistTotal === 'function') {
          window.updateEquipmentChecklistTotal(q.id);
        }
        return;
      }
      if (q.type === 'equipment_dropdown') {
        const equipmentDropdownIds = window.getEquipmentDropdownIds || getEquipmentDropdownIds;
        const ids = equipmentDropdownIds(q.id);
        const typeEl = document.getElementById(ids.typeId);
        const nameEl = document.getElementById(ids.nameId);
        const totalEl = document.getElementById(ids.totalId);
        if (typeEl && ANSWERS[ids.typeId] !== undefined) {
          typeEl.value = ANSWERS[ids.typeId];
          if (typeEl.value === '__other__') {
            if (nameEl) nameEl.disabled = true;
            if (typeof window.setOtherLookupVisibility === 'function') window.setOtherLookupVisibility(q.id, true);
            const otherNameEl = document.getElementById(`${q.id}_other_name`);
            const otherPriceEl = document.getElementById(`${q.id}_other_price`);
            const savedName = ANSWERS[ids.nameId] !== undefined ? ANSWERS[ids.nameId] : '';
            if (nameEl) nameEl.dataset.otherName = savedName;
            if (otherNameEl) otherNameEl.value = savedName;
            if (otherPriceEl && ANSWERS[q.id] !== undefined) otherPriceEl.value = ANSWERS[q.id];
          } else {
            if (nameEl) nameEl.disabled = false;
            populateInstrumentNames(q.id, ANSWERS[ids.typeId], ids);
          }
        }
        if (nameEl && ANSWERS[ids.nameId] !== undefined && typeEl && typeEl.value !== '__other__') nameEl.value = ANSWERS[ids.nameId];
        if (totalEl && ANSWERS[q.id + '_total'] !== undefined) totalEl.value = ANSWERS[q.id + '_total'];
        updateInstrumentDropdownTotal(q.id, ids);
        return;
      }
      if (q.type === 'solvent_calculator') {
        const totalEl = document.getElementById(q.id + '_total');
        if (totalEl && ANSWERS[q.id] !== undefined) totalEl.value = ANSWERS[q.id];
        return;
      }
      if (q.type === 'recurring_cost_calculator') {
        const ids = getRecurringCostIds(q.id);
        const mix = getRecurringMix(q.id);
        const savedNormal = parseRecurringEntries(ANSWERS[q.id + '_normal_phase_solvent_entries']);
        const savedReverse = parseRecurringEntries(ANSWERS[q.id + '_reverse_phase_solvent_entries']);
        const legacySolvents = parseRecurringEntries(ANSWERS[q.id + '_solvent_entries']);
        mix.normalPhaseSolvents = savedNormal.length ? savedNormal : (legacySolvents.length ? legacySolvents : []);
        mix.reversePhaseSolvents = savedReverse.length ? savedReverse : [];
        mix.buffers = parseRecurringEntries(ANSWERS[q.id + '_buffer_entries']);
        mix.modifiers = parseRecurringEntries(ANSWERS[q.id + '_modifier_entries']);
        const savedGradientRows = parseRecurringEntries(ANSWERS[q.id + '_gradient_rows']);
        if (savedGradientRows.length) {
          mix.gradientRows = typeof window.normalizeGradientRows === 'function'
            ? window.normalizeGradientRows(savedGradientRows)
            : savedGradientRows;
        }
        mix.gradientMode = ANSWERS[q.id + '_gradient_mode'] === 'gradient' ? 'gradient' : 'isocratic';
        mix.solvents = [...mix.normalPhaseSolvents, ...mix.reversePhaseSolvents];
        const columnTypeEl = document.getElementById(ids.columnTypeId);
        const columnNameEl = document.getElementById(ids.columnNameId);
        const runEl = document.getElementById(q.id + '_run');
        const flowEl = document.getElementById(q.id + '_flow');
        const gradientFlowEl = document.getElementById(ids.gradientFlowId);
        const totalEl = document.getElementById(q.id + '_total');
        if (columnTypeEl && ANSWERS[ids.columnTypeId] !== undefined) {
          columnTypeEl.value = ANSWERS[ids.columnTypeId];
          populateColumnNames(q.id, ANSWERS[ids.columnTypeId]);
        }
        if (columnNameEl && ANSWERS[ids.columnNameId] !== undefined) {
          columnNameEl.value = ANSWERS[ids.columnNameId];
        }
        if (runEl && ANSWERS[q.id + '_run'] !== undefined) runEl.value = ANSWERS[q.id + '_run'];
        if (flowEl && ANSWERS[q.id + '_flow'] !== undefined) flowEl.value = ANSWERS[q.id + '_flow'];
        if (gradientFlowEl && ANSWERS[q.id + '_gradient_flow'] !== undefined) gradientFlowEl.value = ANSWERS[q.id + '_gradient_flow'];
        renderRecurringList(q.id, 'normal_phase_solvent');
        renderRecurringList(q.id, 'reverse_phase_solvent');
        renderRecurringList(q.id, 'buffer');
        renderRecurringList(q.id, 'modifier');
        if (typeof window.applyRecurringModeVisibility === 'function') {
          window.applyRecurringModeVisibility(q.id, document.getElementById(`${q.id}_calculator`));
        }
        if (totalEl && ANSWERS[q.id] !== undefined) totalEl.value = ANSWERS[q.id];
        updateRecurringCostTotal(q.id);
        return;
      }
      if (q.type === 'column_selector') {
        const ids = getColumnSelectorIds(q.id);
        const columnTypeEl = document.getElementById(ids.columnTypeId);
        const columnNameEl = document.getElementById(ids.columnNameId);
        const totalEl = document.getElementById(ids.totalId);
        if (columnTypeEl && ANSWERS[ids.columnTypeId] !== undefined) {
          columnTypeEl.value = ANSWERS[ids.columnTypeId];
          if (columnTypeEl.value === '__other__') {
            if (columnNameEl) columnNameEl.disabled = true;
            if (typeof window.setOtherLookupVisibility === 'function') window.setOtherLookupVisibility(q.id, true);
            const otherNameEl = document.getElementById(`${q.id}_other_name`);
            const otherPriceEl = document.getElementById(`${q.id}_other_price`);
            const savedName = ANSWERS[ids.columnNameId] !== undefined ? ANSWERS[ids.columnNameId] : '';
            if (columnNameEl) columnNameEl.dataset.otherName = savedName;
            if (otherNameEl) otherNameEl.value = savedName;
            if (otherPriceEl && ANSWERS[q.id] !== undefined) otherPriceEl.value = ANSWERS[q.id];
          } else {
            if (columnNameEl) columnNameEl.disabled = false;
            populateColumnNames(q.id, ANSWERS[ids.columnTypeId], ids);
          }
        }
        if (columnNameEl && ANSWERS[ids.columnNameId] !== undefined && columnTypeEl && columnTypeEl.value !== '__other__') columnNameEl.value = ANSWERS[ids.columnNameId];
        if (totalEl && ANSWERS[q.id] !== undefined) totalEl.value = ANSWERS[q.id];
        updateColumnSelectorTotal(q.id);
        return;
      }
      if (q.type === 'chem_lookup') {
        const nameEl = document.getElementById(q.id + '_name');
        const priceEl = document.getElementById(q.id + '_price');
        const gramsEl = document.getElementById(q.id + '_grams');
        const totalEl = document.getElementById(q.id + '_total');
        const linkEl = document.getElementById(q.id + '_link');
        if (nameEl && ANSWERS[q.id + '_name'] !== undefined) nameEl.value = ANSWERS[q.id + '_name'];
        if (priceEl && ANSWERS[q.id + '_price'] !== undefined) priceEl.value = ANSWERS[q.id + '_price'];
        if (gramsEl && ANSWERS[q.id + '_grams'] !== undefined) gramsEl.value = ANSWERS[q.id + '_grams'];
        if (totalEl && ANSWERS[q.id + '_total'] !== undefined) totalEl.value = ANSWERS[q.id + '_total'];
        if (linkEl && ANSWERS[q.id + '_link']) {
          linkEl.href = ANSWERS[q.id + '_link'];
          linkEl.classList.remove('hidden');
        } else if (linkEl) {
          linkEl.classList.add('hidden');
        }
      } else {
        const el = document.getElementById(q.id);
        if (el && ANSWERS[q.id] !== undefined) {
          el.value = ANSWERS[q.id];
        }
      }
    });
    area.questions.forEach(q => {
      if (q.type === 'chem_lookup') updateChemLookupTotal(q.id);
    });

    // Auto-fill Practicality section from Analytical Performance data
    if (area && area.title === 'Practicality') {
      syncPracticalityFromPerformance();
    }

    // Re-apply the AI-generated highlight after re-rendering (PDF autofill values)
    if (typeof window.reapplyAiFilledMarks === 'function') window.reapplyAiFilledMarks();
  }

  function syncPracticalityFromPerformance() {
    // Auto-fill prac1 (number of analytes) from perf section (perf0)
    const prac1El = document.getElementById('prac1');
    if (prac1El && (!ANSWERS['prac1'] || prac1El.value === '')) {
      if (ANSWERS['perf0'] !== undefined && ANSWERS['perf0'] !== '') {
        prac1El.value = ANSWERS['perf0'];
        ANSWERS['prac1'] = ANSWERS['perf0'];
      }
    }

    // Auto-fill prac3 (analysis time) from econ_rec1 run time or gradient profile
    const prac3El = document.getElementById('prac3');
    if (prac3El && (!ANSWERS['prac3'] || prac3El.value === '')) {
      const mode = ANSWERS['econ_rec1_gradient_mode'];
      if (mode === 'gradient') {
        let gradientRows = [];
        try {
          gradientRows = JSON.parse(ANSWERS['econ_rec1_gradient_rows'] || '[]');
        } catch { gradientRows = []; }
        if (gradientRows.length > 0) {
          const maxTime = Math.max(...gradientRows.map(r => Number(r.time || 0)).filter(Number.isFinite));
          if (maxTime > 0) {
            prac3El.value = String(maxTime);
            ANSWERS['prac3'] = String(maxTime);
          }
        }
      } else if (ANSWERS['econ_rec1_run']) {
        prac3El.value = String(ANSWERS['econ_rec1_run']);
        ANSWERS['prac3'] = String(ANSWERS['econ_rec1_run']);
      }
    }
  }

  function navigateView(direction) {

    saveCurrentTabAnswers();
    const area = QUESTION_AREAS[currentTab];
    if (isFixedCostsAreaLocal(area)) {
      if (direction > 0 && fixedCostsSubTab < FIXED_COST_SUBTABS.length - 1) {
        fixedCostsSubTab += 1;
      } else if (direction < 0 && fixedCostsSubTab > 0) {
        fixedCostsSubTab -= 1;
      } else {
        currentTab += direction;
        if (currentTab < 0) currentTab = 0;
        if (currentTab >= QUESTION_AREAS.length) currentTab = QUESTION_AREAS.length - 1;
        const nextArea = QUESTION_AREAS[currentTab];
        if (isFixedCostsAreaLocal(nextArea)) fixedCostsSubTab = direction > 0 ? 0 : FIXED_COST_SUBTABS.length - 1;
        if (isAnalyticalPerformanceAreaLocal(nextArea)) analyticalPerformanceSubTab = direction > 0 ? 0 : ANALYTICAL_PERFORMANCE_SUBTABS.length - 1;
        if (isAnalyticalConsumablesAreaLocal(nextArea)) analyticalConsumablesSubTab = direction > 0 ? 0 : ANALYTICAL_CONSUMABLES_SUBTABS.length - 1;
      }
    } else if (isAnalyticalPerformanceAreaLocal(area)) {
      if (direction > 0 && analyticalPerformanceSubTab < ANALYTICAL_PERFORMANCE_SUBTABS.length - 1) {
        analyticalPerformanceSubTab += 1;
      } else if (direction < 0 && analyticalPerformanceSubTab > 0) {
        analyticalPerformanceSubTab -= 1;
      } else {
        currentTab += direction;
        if (currentTab < 0) currentTab = 0;
        if (currentTab >= QUESTION_AREAS.length) currentTab = QUESTION_AREAS.length - 1;
        const nextArea = QUESTION_AREAS[currentTab];
        if (isFixedCostsAreaLocal(nextArea)) fixedCostsSubTab = direction > 0 ? 0 : FIXED_COST_SUBTABS.length - 1;
        if (isAnalyticalPerformanceAreaLocal(nextArea)) analyticalPerformanceSubTab = direction > 0 ? 0 : ANALYTICAL_PERFORMANCE_SUBTABS.length - 1;
        if (isAnalyticalConsumablesAreaLocal(nextArea)) analyticalConsumablesSubTab = direction > 0 ? 0 : ANALYTICAL_CONSUMABLES_SUBTABS.length - 1;
      }
    } else if (isAnalyticalConsumablesAreaLocal(area)) {
      if (direction > 0 && analyticalConsumablesSubTab < ANALYTICAL_CONSUMABLES_SUBTABS.length - 1) {
        analyticalConsumablesSubTab += 1;
      } else if (direction < 0 && analyticalConsumablesSubTab > 0) {
        analyticalConsumablesSubTab -= 1;
      } else {
        currentTab += direction;
        if (currentTab < 0) currentTab = 0;
        if (currentTab >= QUESTION_AREAS.length) currentTab = QUESTION_AREAS.length - 1;
        const nextArea = QUESTION_AREAS[currentTab];
        if (isFixedCostsAreaLocal(nextArea)) fixedCostsSubTab = direction > 0 ? 0 : FIXED_COST_SUBTABS.length - 1;
        if (isAnalyticalPerformanceAreaLocal(nextArea)) analyticalPerformanceSubTab = direction > 0 ? 0 : ANALYTICAL_PERFORMANCE_SUBTABS.length - 1;
        if (isAnalyticalConsumablesAreaLocal(nextArea)) analyticalConsumablesSubTab = direction > 0 ? 0 : ANALYTICAL_CONSUMABLES_SUBTABS.length - 1;
      }
    } else {
      currentTab += direction;
      if (currentTab < 0) currentTab = 0;
      if (currentTab >= QUESTION_AREAS.length) currentTab = QUESTION_AREAS.length - 1;
      const nextArea = QUESTION_AREAS[currentTab];
      if (isFixedCostsAreaLocal(nextArea)) fixedCostsSubTab = direction > 0 ? 0 : FIXED_COST_SUBTABS.length - 1;
      if (isAnalyticalPerformanceAreaLocal(nextArea)) analyticalPerformanceSubTab = direction > 0 ? 0 : ANALYTICAL_PERFORMANCE_SUBTABS.length - 1;
      if (isAnalyticalConsumablesAreaLocal(nextArea)) analyticalConsumablesSubTab = direction > 0 ? 0 : ANALYTICAL_CONSUMABLES_SUBTABS.length - 1;
    }
    renderTabs();
    renderQuestions();
    restoreCurrentTabAnswers();
    updateSectionTitle();
    updateProgress();
    updateNavButtons();
    checkFormValidity();
  }

  function goToTab(idx) {
    saveCurrentTabAnswers();
    currentTab = idx;
    if (isFixedCostsAreaLocal(QUESTION_AREAS[currentTab])) fixedCostsSubTab = 0;
    if (isAnalyticalPerformanceAreaLocal(QUESTION_AREAS[currentTab])) analyticalPerformanceSubTab = 0;
    if (isAnalyticalConsumablesAreaLocal(QUESTION_AREAS[currentTab])) analyticalConsumablesSubTab = 0;
    renderTabs();
    renderQuestions();
    restoreCurrentTabAnswers();
    updateSectionTitle();
    updateProgress();
    updateNavButtons();
    checkFormValidity();
  }

  Object.defineProperties(window, {
    saveCurrentTabAnswers: { value: saveCurrentTabAnswers, configurable: true },
    restoreCurrentTabAnswers: { value: restoreCurrentTabAnswers, configurable: true },
    navigateView: { value: navigateView, configurable: true },
    goToTab: { value: goToTab, configurable: true }
  });
}());
