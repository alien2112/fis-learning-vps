/**
 * =============================================================================
 * PERFORMANCE OPTIMIZATION - 2025-01-20
 * Phase 3.1: OCR Worker Thread
 *
 * This worker thread handles CPU-intensive OCR operations off the main thread.
 * At 50k concurrent users, even 1% OCR requests would be 500 concurrent operations.
 * Moving to worker threads prevents event loop blocking.
 *
 * Usage:
 *   const { processOCRInWorker } = require('./services/ocr.service');
 *   const result = await processOCRInWorker(filePath, modelKey, originalName);
 *
 * Benefits:
 *   - Non-blocking OCR processing
 *   - Better CPU utilization on multi-core systems
 *   - Prevents event loop saturation during OCR
 *
 * Rollback: Use processOCR directly instead of processOCRInWorker
 * =============================================================================
 */

const { parentPort, workerData } = require('worker_threads');
const Tesseract = require('tesseract.js');
const path = require('path');
const fs = require('fs').promises;

// Temp directory for worker
const tempDir = path.join(__dirname, '../../temp');

// OCR configurations (same as main service)
const OCR_CONFIG = {
  'tesseract-default': {
    name: 'Tesseract Default',
    lang: 'eng',
    oem: 3,
    psm: 3,
    description: 'Standard OCR with automatic page segmentation'
  },
  'tesseract-accurate': {
    name: 'Tesseract LSTM (Best)',
    lang: 'eng',
    oem: 1,
    psm: 3,
    description: 'LSTM neural network for maximum accuracy'
  },
  'tesseract-arabic': {
    name: 'Tesseract Arabic',
    lang: 'ara',
    oem: 3,
    psm: 3,
    description: 'Optimized for Arabic text recognition'
  },
  'tesseract-multilang': {
    name: 'Tesseract Multi-Language',
    lang: 'eng+ara',
    oem: 3,
    psm: 3,
    description: 'Supports English and Arabic simultaneously'
  }
};

/**
 * Preprocess text - clean OCR output
 */
function preprocessText(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/[@#*&^]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Process OCR on image files
 */
async function processOCRImages(imagePaths, modelKey) {
  const config = OCR_CONFIG[modelKey] || OCR_CONFIG['tesseract-default'];

  let allText = '';
  let totalConfidence = 0;
  let totalWords = 0;
  let processedPages = 0;

  for (let i = 0; i < imagePaths.length; i++) {
    const imagePath = imagePaths[i];
    let worker = null;

    try {
      worker = await Tesseract.createWorker(config.lang, config.oem, {
        logger: m => {
          if (m.status === 'recognizing text' && m.progress) {
            parentPort.postMessage({
              type: 'progress',
              page: i + 1,
              total: imagePaths.length,
              progress: Math.round(m.progress * 100)
            });
          }
        }
      });

      await worker.setParameters({
        tessedit_pageseg_mode: config.psm.toString(),
      });

      const { data } = await worker.recognize(imagePath);

      const extractedText = data.text || '';
      const hasText = extractedText.trim().length > 0;

      if (hasText) {
        const cleanedText = preprocessText(extractedText);

        if (imagePaths.length > 1) {
          allText += `\n--- Page ${i + 1} ---\n`;
        }
        allText += cleanedText;
        totalConfidence += data.confidence || 0;
        totalWords += data.words?.length || 0;
        processedPages++;
      }
    } catch (pageError) {
      // Log error but continue with remaining pages
      parentPort.postMessage({
        type: 'progress',
        page: i + 1,
        total: imagePaths.length,
        error: `Page ${i + 1} failed: ${pageError.message}`
      });
    } finally {
      // Always terminate worker to prevent memory leaks
      if (worker) {
        try { await worker.terminate(); } catch (_) { /* ignore */ }
        worker = null;
      }
    }
  }

  const avgConfidence = processedPages > 0 ? totalConfidence / processedPages : 0;

  return {
    text: allText.trim(),
    confidence: Math.round(avgConfidence * 100) / 100,
    wordCount: totalWords,
    pageCount: processedPages,
    modelUsed: modelKey
  };
}

// Main worker execution
(async () => {
  try {
    const { imagePaths, modelKey } = workerData;

    if (!imagePaths || imagePaths.length === 0) {
      throw new Error('No images to process');
    }

    const result = await processOCRImages(imagePaths, modelKey);

    // Send result back to parent
    parentPort.postMessage({
      type: 'result',
      success: true,
      data: result
    });
  } catch (error) {
    parentPort.postMessage({
      type: 'result',
      success: false,
      error: error.message
    });
  }
})();
