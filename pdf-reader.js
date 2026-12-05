(function () {
  const NUMERIC_STRING_PATTERN = /^\s*[-+]?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:e[-+]?\d+)?(?:\s*[a-zA-Zµμ%°²^/·-]+)?\s*$/i;

  function collectNumericValues(value, output, forceNumericString, key = '') {
    if (typeof value === 'number' && Number.isFinite(value)) {
      output.push(value);
      return;
    }
    if (typeof value === 'string') {
      const numericField = /(?:^|_)(?:amount|price|percent|percentage|time|flow|total|volume|weight|concentration|difficulty|value|score|run|gradientflow)$/i.test(key);
      if ((forceNumericString || numericField) && NUMERIC_STRING_PATTERN.test(value)) {
        const match = value.match(/[-+]?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:e[-+]?\d+)?/i);
        if (match) output.push(match[0]);
      } else if (/(?:_items|_entries)$/.test(key) && /^[\[{]/.test(value.trim())) {
        try {
          collectNumericValues(JSON.parse(value), output, false);
        } catch {
          return;
        }
      }
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(item => collectNumericValues(item, output, false));
      return;
    }
    if (value && typeof value === 'object') {
      Object.entries(value).forEach(([childKey, childValue]) => {
        collectNumericValues(childValue, output, false, childKey);
      });
    }
  }

  function normalizeNumericToken(value) {
    const text = String(value).trim();
    const number = Number(text.replace(',', '.'));
    return Number.isFinite(number) ? String(number) : text;
  }

  function getPdfNumericTokens(text) {
    const tokens = new Set();
    const matches = String(text || '').match(/[-+]?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:e[-+]?\d+)?/gi) || [];
    matches.forEach(token => {
      tokens.add(normalizeNumericToken(token));
      if (/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(token)) {
        tokens.add(normalizeNumericToken(token.replace(/,/g, '')));
      }
      if (/^[+-]?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(token)) {
        tokens.add(normalizeNumericToken(token.replace(/\./g, '').replace(',', '.')));
      }
    });
    return tokens;
  }

  function checkNumericAnswersAgainstPdf(answers, pdfText, ignoredQuestionIds = []) {
    const answerMap = answers && typeof answers === 'object' && !Array.isArray(answers) ? answers : {};
    const pdfTokens = getPdfNumericTokens(pdfText);
    const ignoredIds = new Set(ignoredQuestionIds);
    const questionIds = (window.QUESTION_AREAS || []).flatMap(area =>
      (area.questions || []).filter(question => question && question.type !== 'label').map(question => question.id)
    );
    const unverified = [];

    questionIds.forEach(questionId => {
      if (ignoredIds.has(questionId)) return;
      const values = [];
      const keys = Object.keys(answerMap).filter(key => key === questionId || key.startsWith(`${questionId}_`));
      keys.forEach(key => {
        collectNumericValues(
          answerMap[key],
          values,
          key === questionId && (window.QUESTION_AREAS || [])
            .some(area => (area.questions || []).some(question => question.id === questionId && question.type === 'number')),
          key
        );
      });
      if (values.some(value => !pdfTokens.has(normalizeNumericToken(value)))) {
        unverified.push(questionId);
      }
    });

    return [...new Set(unverified)];
  }

  async function extractPdfText(file) {
    if (!file || file.type !== 'application/pdf') {
      throw new Error('Please choose a PDF file.');
    }
    if (!window.pdfjsLib) throw new Error('PDF text extraction is not ready yet. Please try again.');

    const buffer = await file.arrayBuffer();
    const pdf = await window.pdfjsLib.getDocument({ data: buffer }).promise;
    const pages = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(content.items.map(item => item.str || '').join(' '));
    }
    const text = pages.join('\n\n').replace(/\s+/g, ' ').trim();
    if (!text) throw new Error('No selectable text was found in this PDF. Scanned image PDFs are not supported.');
    return text;
  }

  async function fillQuestionnaireFromPdf(file, questionnaire) {
    const text = await extractPdfText(file);
    const result = await window.requestQuestionnaireFill(text, questionnaire);
    if (result && result.success) {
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
        result.unfilled = Array.isArray(result.unfilled) ? result.unfilled.filter(id => !derivedIds.has(id)) : result.unfilled;
      }
      result.unverifiedNumericAnswers = checkNumericAnswersAgainstPdf(
        result.questionnaire?.answers || result.answers,
        text,
        Object.keys(result.derivedAnswers || {})
      );
    }
    return result;
  }

  Object.defineProperties(window, {
    extractPdfText: { value: extractPdfText, configurable: true },
    fillQuestionnaireFromPdf: { value: fillQuestionnaireFromPdf, configurable: true },
    checkNumericAnswersAgainstPdf: { value: checkNumericAnswersAgainstPdf, configurable: true }
  });
}());
