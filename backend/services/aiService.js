const fs = require('fs');
const axios = require('axios');
const FormData = require('form-data');

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://127.0.0.1:5001';
const AI_TIMEOUT_MS = 20000;
const SUPPORTED_AI_CATEGORIES = [
  'Roads',
  'Garbage',
  'Water Supply',
  'Drainage',
  'Electricity and Streetlights',
  'Public Infrastructure',
  'Other',
];

async function checkAIServiceHealth() {
  try {
    const response = await axios.get(`${AI_SERVICE_URL}/health`, { timeout: 3000 });
    return { reachable: true, data: response.data };
  } catch (error) {
    return { reachable: false, message: error.message };
  }
}

async function predictCivicIssue(filePath, originalFilename, mimeType) {
  try {
    const form = new FormData();
    form.append('image', fs.createReadStream(filePath), {
      filename: originalFilename || 'issue.jpg',
      contentType: mimeType || 'image/jpeg',
    });

    const response = await axios.post(`${AI_SERVICE_URL}/predict`, form, {
      headers: form.getHeaders(),
      timeout: AI_TIMEOUT_MS,
      maxContentLength: 6 * 1024 * 1024,
      maxBodyLength: 6 * 1024 * 1024,
    });

    const body = response.data;
    if (
      !body ||
      body.success !== true ||
      !body.prediction ||
      !SUPPORTED_AI_CATEGORIES.includes(body.prediction.category) ||
      typeof body.prediction.confidence !== 'number' ||
      body.prediction.confidence < 0 ||
      body.prediction.confidence > 1
    ) {
      return {
        available: false,
        aiPredictionStatus: 'unavailable',
        message: 'AI service returned an invalid response. Please select the category manually.',
      };
    }

    const pred = body.prediction;
    const isUncertain = Boolean(pred.isUncertain) || pred.confidence < 0.65;
    let aiPredictionStatus = 'completed';
    if (!pred.trainedModelLoaded) {
      aiPredictionStatus = 'demo_mode';
    } else if (isUncertain) {
      aiPredictionStatus = 'uncertain';
    }

    return {
      available: true,
      aiPredictionStatus,
      prediction: {
        category: pred.category,
        confidence: pred.confidence,
        isUncertain,
        mode: pred.mode || 'demo-heuristic',
        trainedModelLoaded: Boolean(pred.trainedModelLoaded),
        modelVersion: pred.modelVersion || body.model || 'civic-issue-classifier',
        note: pred.note || '',
      },
    };
  } catch (error) {
    const isTimeout = error.code === 'ECONNABORTED';
    console.warn(
      `[AIService] Image prediction unavailable (${isTimeout ? 'timeout' : error.code || error.message})`
    );
    return {
      available: false,
      aiPredictionStatus: 'unavailable',
      message: 'AI detection is temporarily unavailable. Please select the category manually.',
    };
  }
}

async function analyzeComplaintText(title, description) {
  try {
    const response = await axios.post(
      `${AI_SERVICE_URL}/analyze-text`,
      { title: title || '', description: description || '' },
      { timeout: 5000 }
    );
    const body = response.data;
    if (!body || body.success !== true || !body.analysis) {
      return { available: false, message: 'Text analysis unavailable.' };
    }
    return { available: true, analysis: body.analysis };
  } catch (error) {
    return {
      available: false,
      message: 'AI text analysis service is currently unavailable.',
    };
  }
}

module.exports = {
  AI_SERVICE_URL,
  checkAIServiceHealth,
  predictCivicIssue,
  analyzeComplaintText,
};
