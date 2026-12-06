/**
 * CivicLens AI - Phase 2 API Client
 * Uses HttpOnly cookie authentication (credentials: 'include') with Express backend.
 */
(function (global) {
  'use strict';

  const host =
    typeof window !== 'undefined' && window.location.hostname === 'localhost'
      ? 'localhost'
      : '127.0.0.1';

  const API_CONFIG = {
    BACKEND_BASE_URL: `http://${host}:5000`,
    AI_SERVICE_URL: `http://${host}:5001`,
  };

  const TOKEN_KEY = 'civiclens_session_token';
  const isHttpsProd =
    typeof window !== 'undefined' && window.location.protocol === 'https:';

  function setSessionToken(token) {
    // In HTTPS production, rely strictly on HttpOnly cookies
    if (isHttpsProd) return;
    try {
      if (token) sessionStorage.setItem(TOKEN_KEY, token);
    } catch (_) {}
  }

  function getSessionToken() {
    if (isHttpsProd) return '';
    try {
      return sessionStorage.getItem(TOKEN_KEY) || '';
    } catch (_) {
      return '';
    }
  }

  function clearSessionToken() {
    try {
      sessionStorage.removeItem(TOKEN_KEY);
    } catch (_) {}
  }

  async function apiFetch(endpoint, options = {}) {
    const url = `${API_CONFIG.BACKEND_BASE_URL}${endpoint}`;
    const isFormData = options.body instanceof FormData;
    const token = getSessionToken();

    const headers = {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    };

    let response;
    try {
      response = await fetch(url, {
        ...options,
        headers,
        credentials: 'include',
      });
    } catch (networkError) {
      const err = new Error(
        `Unable to reach the CivicLens backend server (${API_CONFIG.BACKEND_BASE_URL}). Please verify the backend server is running.`
      );
      err.cause = networkError;
      throw err;
    }

    let payload = null;
    try {
      payload = await response.json();
    } catch (_) {
      payload = { success: false, message: 'Unexpected server response.' };
    }

    if (!response.ok) {
      const error = new Error(payload.message || `Request failed (${response.status})`);
      error.status = response.status;
      error.payload = payload;
      throw error;
    }

    return payload;
  }

  // Authentication APIs
  function registerUser(data) {
    return apiFetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  function loginUser(data) {
    return apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async function logoutUser() {
    clearSessionToken();
    return apiFetch('/api/auth/logout', {
      method: 'POST',
    });
  }

  function getCurrentUser() {
    return apiFetch('/api/auth/me', {
      method: 'GET',
    });
  }

  function updateProfile(data) {
    return apiFetch('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  // Public Transparency APIs (no login required)
  function getPublicStats() {
    return apiFetch('/api/public/stats', { method: 'GET' });
  }

  function getPublicOverview(params = {}) {
    return apiFetch(`/api/public/overview${buildQuery(params)}`, { method: 'GET' });
  }

  function getPublicAreas(params = {}) {
    return apiFetch(`/api/public/areas${buildQuery(params)}`, { method: 'GET' });
  }

  function getPublicCategories(params = {}) {
    return apiFetch(`/api/public/categories${buildQuery(params)}`, { method: 'GET' });
  }

  function getPublicTrends(params = {}) {
    return apiFetch(`/api/public/trends${buildQuery(params)}`, { method: 'GET' });
  }

  function getPublicMap(params = {}) {
    return apiFetch(`/api/public/map${buildQuery(params)}`, { method: 'GET' });
  }

  function getPublicRecent(params = {}) {
    return apiFetch(`/api/public/recent${buildQuery(params)}`, { method: 'GET' });
  }

  function getPublicCsvUrl(params = {}) {
    return `${API_CONFIG.BACKEND_BASE_URL}/api/public/export.csv${buildQuery(params)}`;
  }

  // Citizen Complaint & AI APIs
  function analyzeComplaintImage(formData) {
    return apiFetch('/api/complaints/analyze', {
      method: 'POST',
      body: formData,
    });
  }

  function analyzeComplaintText(title, description) {
    return apiFetch('/api/complaints/analyze-text', {
      method: 'POST',
      body: JSON.stringify({ title, description }),
    });
  }

  function checkSimilarComplaints(data) {
    return apiFetch('/api/complaints/check-similar', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  function submitComplaint(formData) {
    return apiFetch('/api/complaints', {
      method: 'POST',
      body: formData,
    });
  }

  function getMyComplaints(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query.set(key, String(value));
      }
    });
    const qs = query.toString();
    return apiFetch(`/api/complaints/my${qs ? `?${qs}` : ''}`, {
      method: 'GET',
    });
  }

  function getComplaintById(id) {
    return apiFetch(`/api/complaints/${encodeURIComponent(id)}`, {
      method: 'GET',
    });
  }

  function supportComplaint(id) {
    return apiFetch(`/api/complaints/${encodeURIComponent(id)}/support`, {
      method: 'POST',
    });
  }

  // Administrator Analytics, Map & Management APIs
  function buildQuery(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query.set(key, String(value));
      }
    });
    const qs = query.toString();
    return qs ? `?${qs}` : '';
  }

  function getAdminComplaints(params = {}) {
    return apiFetch(`/api/admin/complaints${buildQuery(params)}`, { method: 'GET' });
  }

  function getAnalyticsOverview(params = {}) {
    return apiFetch(`/api/admin/analytics/overview${buildQuery(params)}`, { method: 'GET' });
  }

  function getCategoryAnalytics(params = {}) {
    return apiFetch(`/api/admin/analytics/categories${buildQuery(params)}`, { method: 'GET' });
  }

  function getStatusAnalytics(params = {}) {
    return apiFetch(`/api/admin/analytics/status${buildQuery(params)}`, { method: 'GET' });
  }

  function getMonthlyAnalytics(params = {}) {
    return apiFetch(`/api/admin/analytics/monthly${buildQuery(params)}`, { method: 'GET' });
  }

  function getPriorityAnalytics(params = {}) {
    return apiFetch(`/api/admin/analytics/priority${buildQuery(params)}`, { method: 'GET' });
  }

  function getLocationAnalytics(params = {}) {
    return apiFetch(`/api/admin/analytics/locations${buildQuery(params)}`, { method: 'GET' });
  }

  function getMapComplaints(params = {}) {
    return apiFetch(`/api/admin/map/complaints${buildQuery(params)}`, { method: 'GET' });
  }

  function updateComplaintStatus(id, status, note) {
    return apiFetch(`/api/admin/complaints/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, note }),
    });
  }

  function assignComplaint(id, assignedTo, note) {
    return apiFetch(`/api/admin/complaints/${encodeURIComponent(id)}/assign`, {
      method: 'PATCH',
      body: JSON.stringify({ assignedTo, note }),
    });
  }

  function updateComplaintPriority(id, priority, note) {
    return apiFetch(`/api/admin/complaints/${encodeURIComponent(id)}/priority`, {
      method: 'PATCH',
      body: JSON.stringify({ priority, note }),
    });
  }

  function getAdminDuplicates(reviewStatus = 'flagged') {
    return apiFetch(`/api/admin/duplicates${buildQuery({ reviewStatus })}`, {
      method: 'GET',
    });
  }

  function confirmDuplicate(id, primaryId, note) {
    return apiFetch(`/api/admin/duplicates/${encodeURIComponent(id)}/confirm`, {
      method: 'PATCH',
      body: JSON.stringify({ primaryId, note }),
    });
  }

  function rejectDuplicate(id, note) {
    return apiFetch(`/api/admin/duplicates/${encodeURIComponent(id)}/reject`, {
      method: 'PATCH',
      body: JSON.stringify({ note }),
    });
  }

  function getHotspots(params = {}) {
    return apiFetch(`/api/admin/hotspots${buildQuery(params)}`, {
      method: 'GET',
    });
  }

  function getHotspotDetails(hotspotId, params = {}) {
    return apiFetch(`/api/admin/hotspots/${encodeURIComponent(hotspotId)}${buildQuery(params)}`, {
      method: 'GET',
    });
  }

  function getInsightsOverview(params = {}) {
    return apiFetch(`/api/admin/insights/overview${buildQuery(params)}`, {
      method: 'GET',
    });
  }

  // Citizen Notifications
  function getMyNotifications() {
    return apiFetch('/api/notifications/my', { method: 'GET' });
  }

  function markNotificationRead(id) {
    return apiFetch(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
  }

  function markAllNotificationsRead() {
    return apiFetch('/api/notifications/read-all', { method: 'PATCH' });
  }

  // AI Civic Assistant
  function sendAssistantMessage(message, language = 'en', isAdminMode = false) {
    const endpoint = isAdminMode ? '/api/assistant/admin/chat' : '/api/assistant/chat';
    return apiFetch(endpoint, {
      method: 'POST',
      body: JSON.stringify({ message, language }),
    });
  }

  function getAssistantSuggestions(language = 'en', mode = 'citizen') {
    return apiFetch(`/api/assistant/suggestions${buildQuery({ language, mode })}`, {
      method: 'GET',
    });
  }

  function resolveUploadUrl(imageUrl) {
    if (!imageUrl) return '';
    if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
      return imageUrl;
    }
    return `${API_CONFIG.BACKEND_BASE_URL}${imageUrl}`;
  }

  global.CivicAPI = {
    API_CONFIG,
    setSessionToken,
    getSessionToken,
    clearSessionToken,
    getPublicStats,
    getPublicOverview,
    getPublicAreas,
    getPublicCategories,
    getPublicTrends,
    getPublicMap,
    getPublicRecent,
    getPublicCsvUrl,
    registerUser,
    loginUser,
    logoutUser,
    getCurrentUser,
    updateProfile,
    analyzeComplaintImage,
    analyzeComplaintText,
    checkSimilarComplaints,
    submitComplaint,
    getMyComplaints,
    getComplaintById,
    supportComplaint,
    getAdminComplaints,
    getAnalyticsOverview,
    getCategoryAnalytics,
    getStatusAnalytics,
    getMonthlyAnalytics,
    getPriorityAnalytics,
    getLocationAnalytics,
    getMapComplaints,
    updateComplaintStatus,
    assignComplaint,
    updateComplaintPriority,
    getAdminDuplicates,
    confirmDuplicate,
    rejectDuplicate,
    getHotspots,
    getHotspotDetails,
    getInsightsOverview,
    getMyNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    sendAssistantMessage,
    getAssistantSuggestions,
    resolveUploadUrl,
  };
})(window);
