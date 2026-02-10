/**
 * OCR Service
 * Text extraction from images and PDFs using Tesseract.js
 *
 * =============================================================================
 * PERFORMANCE OPTIMIZATION - 2025-01-20
 * Phase 3.1: Added worker thread support for CPU-intensive OCR operations
 *
 * Use processOCRInWorker() for non-blocking OCR on the main thread.
 * Original processOCR() still available for backwards compatibility.
 *
 * Environment variables:
 *   OCR_USE_WORKER_THREADS=true  - Enable worker threads (recommended for production)
 *   OCR_WORKER_TIMEOUT=120000    - Worker timeout in ms (default: 2 minutes)
 *
 * Rollback: Set OCR_USE_WORKER_THREADS=false or use processOCR() directly
 * =============================================================================
 */

const Tesseract = require('tesseract.js');
const path = require('path');
const fs = require('fs').promises;
const { Worker } = require('worker_threads');
const logger = require('../config/logger');
const {
  OCRExtractionError,
  UnsupportedFileTypeError,
  FileNotFoundError,
  TimeoutError
} = require('../utils/errors');

// =============================================================================
// PERFORMANCE OPTIMIZATION - 2025-01-20
// Worker thread configuration
// =============================================================================
const OCR_USE_WORKER_THREADS = process.env.OCR_USE_WORKER_THREADS !== 'false';
const OCR_WORKER_TIMEOUT = parseInt(process.env.OCR_WORKER_TIMEOUT) || 120000; // 2 minutes

// Optional dependencies for enhanced features
let sharp = null;
try {
    sharp = require('sharp');
} catch (err) {
    logger.warn('Sharp not available. Image preprocessing will be skipped.');
}

let pdfjsLib = null;
let createCanvas = null;
try {
    pdfjsLib = require('pdfjs-dist/legacy/build/pdf.mjs');
    const canvas = require('canvas');
    createCanvas = canvas.createCanvas;
} catch (err) {
    logger.warn('PDF support libraries not fully available. PDF conversion may fail.');
}

// Ensure temp directory exists
const tempDir = path.join(__dirname, '../../temp');
fs.mkdir(tempDir, { recursive: true }).catch(console.error);

/**
 * OCR Model Configurations
 */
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
 * Preprocess image for better OCR accuracy
 */
async function preprocessImage(inputPath, outputPath) {
    try {
        if (!sharp) {
            logger.debug('Sharp not available, using original image without preprocessing');
            await fs.copyFile(inputPath, outputPath);
            return outputPath;
        }

        await sharp(inputPath)
            .greyscale()
            .normalise()
            .sharpen()
            .png()
            .toFile(outputPath);

        logger.debug(`Image preprocessed: ${outputPath}`);
        return outputPath;
    } catch (error) {
        logger.warn(`Image preprocessing failed: ${error.message}, using original image`);
        try {
            await fs.copyFile(inputPath, outputPath);
            return outputPath;
        } catch (copyError) {
            return inputPath;
        }
    }
}

/**
 * Convert PDF to images for OCR processing
 */
async function convertPdfToImages(pdfPath, options = {}) {
    const images = [];
    const maxPages = options.maxPages || 50;
    const chunkSize = options.chunkSize || 10;

    logger.info('Converting PDF to images', { pdfPath, maxPages, chunkSize });

    try {
        if (!pdfjsLib || !createCanvas) {
            throw new Error('PDF conversion libraries not available. Install pdfjs-dist and canvas packages.');
        }

        const data = new Uint8Array(await fs.readFile(pdfPath));
        // Configure pdfjs with local font data to prevent network issues
        const pdf = await pdfjsLib.getDocument({ 
            data,
            // Use built-in font data to avoid network requests
            fontExtraProperties: true
        }).promise;

        const totalPages = Math.min(pdf.numPages, maxPages);
        logger.info('Processing PDF pages', { totalPages, maxPages });

        for (let chunkStart = 1; chunkStart <= totalPages; chunkStart += chunkSize) {
            const chunkEnd = Math.min(chunkStart + chunkSize - 1, totalPages);

            for (let i = chunkStart; i <= chunkEnd; i++) {
                try {
                    const page = await pdf.getPage(i);
                    const scale = 2.0;
                    const viewport = page.getViewport({ scale });

                    const canvas = createCanvas(viewport.width, viewport.height);
                    const context = canvas.getContext('2d');

                    await page.render({
                        canvasContext: context,
                        viewport: viewport
                    }).promise;

                    const imagePath = path.join(tempDir, `page_${Date.now()}_${i}.png`);
                    const buffer = canvas.toBuffer('image/png');
                    await fs.writeFile(imagePath, buffer);
                    images.push(imagePath);

                    canvas.width = 0;
                    canvas.height = 0;
                } catch (pageError) {
                    logger.error(`Error processing PDF page ${i}`, { error: pageError.message });
                }
            }

            if (chunkEnd < totalPages) {
                await new Promise(resolve => setTimeout(resolve, 100));
            }
        }

        logger.info('PDF converted using pdfjs-dist', { imageCount: images.length });
    } catch (error) {
        logger.error('PDF conversion failed', error);
        throw new Error(`PDF conversion failed: ${error.message}`);
    }

    if (images.length === 0) {
        throw new Error('No images generated from PDF');
    }

    return images;
}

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
 * Process OCR on a file (image or PDF)
 */
async function processOCR(filePath, modelKey = 'tesseract-default', originalName = '') {
    const config = OCR_CONFIG[modelKey] || OCR_CONFIG['tesseract-default'];

    logger.info('Processing OCR', { modelKey, fileName: originalName });

    // Check if file is PDF
    let isPdf = false;
    try {
        isPdf = originalName && originalName.toLowerCase().endsWith('.pdf');
        if (!isPdf) {
            const buffer = await fs.readFile(filePath);
            const header = buffer.slice(0, 4).toString('hex');
            isPdf = header === '25504446'; // %PDF in hex
        }
    } catch (err) {
        logger.warn('Error checking PDF', { error: err.message });
    }

    let imagesToProcess = [];
    let tempFiles = [];

    try {
        if (isPdf) {
            logger.info('Converting PDF to images for OCR...');
            imagesToProcess = await convertPdfToImages(filePath, { maxPages: 50, chunkSize: 10 });
            tempFiles = [...imagesToProcess];
            logger.info(`Converted PDF to ${imagesToProcess.length} images`);
        } else {
            const preprocessedPath = path.join(tempDir, `preprocessed_${Date.now()}.png`);
            await preprocessImage(filePath, preprocessedPath);
            imagesToProcess = [preprocessedPath];
            tempFiles = [preprocessedPath];
        }

        if (imagesToProcess.length === 0) {
            throw new Error('No images to process');
        }

        let allText = '';
        let totalConfidence = 0;
        let totalWords = 0;
        let processedPages = 0;

        for (let i = 0; i < imagesToProcess.length; i++) {
            const imagePath = imagesToProcess[i];
            logger.debug(`Processing image ${i + 1}/${imagesToProcess.length} with ${modelKey}...`);

            let worker = null;
            try {
                worker = await Tesseract.createWorker(config.lang, config.oem, {
                    logger: m => {
                        if (m.status === 'recognizing text' && m.progress) {
                            logger.debug('OCR progress', { progress: Math.round(m.progress * 100) });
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

                    if (imagesToProcess.length > 1) {
                        allText += `\n--- Page ${i + 1} ---\n`;
                    }
                    allText += cleanedText;
                    totalConfidence += data.confidence || 0;
                    totalWords += data.words?.length || 0;
                    processedPages++;
                }

                await worker.terminate();
                worker = null;
            } catch (pageError) {
                logger.error(`Error processing image ${i + 1}`, { error: pageError.message });
                if (worker) {
                    try { await worker.terminate(); } catch (e) { /* ignore */ }
                }
            }
        }

        // Clean up temp files
        for (const tempFile of tempFiles) {
            try {
                await fs.unlink(tempFile);
            } catch (e) {
                logger.debug(`Failed to delete temp file: ${tempFile}`);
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
    } catch (error) {
        // Clean up on error
        for (const tempFile of tempFiles) {
            try { await fs.unlink(tempFile); } catch (e) { /* ignore */ }
        }
        throw error;
    }
}

/**
 * Extract text from file buffer
 */
async function extractTextFromBuffer(buffer, fileName, modelKey = 'tesseract-default') {
    const tempFilePath = path.join(tempDir, `upload_${Date.now()}_${fileName}`);

    try {
        await fs.writeFile(tempFilePath, buffer);
        const result = await processOCR(tempFilePath, modelKey, fileName);
        return result;
    } finally {
        try {
            await fs.unlink(tempFilePath);
        } catch (e) {
            logger.debug(`Failed to delete temp upload file: ${tempFilePath}`);
        }
    }
}

// =============================================================================
// PERFORMANCE OPTIMIZATION - 2025-01-20
// Phase 3.1: Worker thread implementation for non-blocking OCR
// =============================================================================

/**
 * Process OCR using worker thread (non-blocking)
 * This prevents event loop blocking during CPU-intensive OCR operations
 *
 * @param {string} filePath - Path to the file
 * @param {string} modelKey - OCR model to use
 * @param {string} originalName - Original filename
 * @returns {Promise<Object>} OCR result
 */
async function processOCRInWorker(filePath, modelKey = 'tesseract-default', originalName = '') {
    // If worker threads are disabled, fall back to regular processing
    if (!OCR_USE_WORKER_THREADS) {
        logger.debug('Worker threads disabled, using synchronous OCR processing');
        return processOCR(filePath, modelKey, originalName);
    }

    logger.info('Processing OCR in worker thread', { modelKey, fileName: originalName });

    // Check if file is PDF
    let isPdf = false;
    try {
        isPdf = originalName && originalName.toLowerCase().endsWith('.pdf');
        if (!isPdf) {
            const buffer = await fs.readFile(filePath);
            const header = buffer.slice(0, 4).toString('hex');
            isPdf = header === '25504446'; // %PDF in hex
        }
    } catch (err) {
        logger.warn('Error checking PDF', { error: err.message });
    }

    let imagesToProcess = [];
    let tempFiles = [];

    try {
        if (isPdf) {
            logger.info('Converting PDF to images for OCR...');
            imagesToProcess = await convertPdfToImages(filePath, { maxPages: 50, chunkSize: 10 });
            tempFiles = [...imagesToProcess];
            logger.info(`Converted PDF to ${imagesToProcess.length} images`);
        } else {
            const preprocessedPath = path.join(tempDir, `preprocessed_${Date.now()}.png`);
            await preprocessImage(filePath, preprocessedPath);
            imagesToProcess = [preprocessedPath];
            tempFiles = [preprocessedPath];
        }

        if (imagesToProcess.length === 0) {
            throw new Error('No images to process');
        }

        // Process in worker thread
        const result = await new Promise((resolve, reject) => {
            const workerPath = path.join(__dirname, '../workers/ocr.worker.js');

            const worker = new Worker(workerPath, {
                workerData: {
                    imagePaths: imagesToProcess,
                    modelKey
                }
            });

            // Timeout handler
            const timeoutId = setTimeout(() => {
                worker.terminate();
                reject(new TimeoutError(`OCR processing timed out after ${OCR_WORKER_TIMEOUT}ms`));
            }, OCR_WORKER_TIMEOUT);

            worker.on('message', (message) => {
                if (message.type === 'progress') {
                    logger.debug(`OCR progress: Page ${message.page}/${message.total} - ${message.progress}%`);
                } else if (message.type === 'result') {
                    clearTimeout(timeoutId);
                    if (message.success) {
                        resolve(message.data);
                    } else {
                        reject(new OCRExtractionError(message.error));
                    }
                }
            });

            worker.on('error', (error) => {
                clearTimeout(timeoutId);
                reject(new OCRExtractionError(`Worker error: ${error.message}`));
            });

            worker.on('exit', (code) => {
                clearTimeout(timeoutId);
                if (code !== 0) {
                    reject(new OCRExtractionError(`Worker exited with code ${code}`));
                }
            });
        });

        // Clean up temp files
        for (const tempFile of tempFiles) {
            try {
                await fs.unlink(tempFile);
            } catch (e) {
                logger.debug(`Failed to delete temp file: ${tempFile}`);
            }
        }

        logger.info('OCR worker completed successfully', {
            pageCount: result.pageCount,
            wordCount: result.wordCount
        });

        return result;
    } catch (error) {
        // Clean up on error
        for (const tempFile of tempFiles) {
            try { await fs.unlink(tempFile); } catch (e) { /* ignore */ }
        }
        logger.error('OCR worker error:', { error: error.message });
        throw error;
    }
}

/**
 * Extract text from file buffer using worker thread
 * =============================================================================
 * PERFORMANCE OPTIMIZATION - 2025-01-20
 * Wrapper that uses worker threads when enabled
 * =============================================================================
 */
async function extractTextFromBufferAsync(buffer, fileName, modelKey = 'tesseract-default') {
    const tempFilePath = path.join(tempDir, `upload_${Date.now()}_${fileName}`);

    try {
        await fs.writeFile(tempFilePath, buffer);

        // Use worker thread if enabled
        if (OCR_USE_WORKER_THREADS) {
            const result = await processOCRInWorker(tempFilePath, modelKey, fileName);
            return result;
        } else {
            const result = await processOCR(tempFilePath, modelKey, fileName);
            return result;
        }
    } finally {
        try {
            await fs.unlink(tempFilePath);
        } catch (e) {
            logger.debug(`Failed to delete temp upload file: ${tempFilePath}`);
        }
    }
}

// Log worker thread status on module load
if (OCR_USE_WORKER_THREADS) {
    logger.info('OCR Service: Worker threads ENABLED for non-blocking processing');
} else {
    logger.info('OCR Service: Worker threads DISABLED (synchronous processing)');
}

module.exports = {
    processOCR,
    processOCRInWorker,           // NEW - 2025-01-20: Worker thread version
    extractTextFromBuffer,
    extractTextFromBufferAsync,   // NEW - 2025-01-20: Async wrapper with worker support
    preprocessImage,
    convertPdfToImages,
    preprocessText,
    OCR_CONFIG,
    // Export config for external use
    OCR_USE_WORKER_THREADS,
    OCR_WORKER_TIMEOUT
};
