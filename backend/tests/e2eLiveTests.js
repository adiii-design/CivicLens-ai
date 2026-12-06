/**
 * CivicLens AI 3.0 - Live End-to-End Integration Test Suite
 * Runs against live servers on :5000 (Node/MongoDB), :5001 (Flask), and :8080 (Frontend).
 * Cleans up all synthetic test records after completion.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const FormData = require('form-data');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });

const BACKEND = 'http://127.0.0.1:5000';
const AI_URL = 'http://127.0.0.1:5001';
const FRONTEND = 'http://127.0.0.1:8080';

// Valid 32x32 JPEG bytes
const TINY_JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAgACADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDmaKKKACiiigAooooAKKKKAP/Z',
  'base64'
);

async function run() {
  const ts = Date.now();
  const emailA = `e2e_citA_${ts}@test.civiclens`;
  const emailB = `e2e_citB_${ts}@test.civiclens`;
  const emailAdmin = `e2e_adm_${ts}@test.civiclens`;
  const password = 'TestUser@2026';

  let createdComplaintId = null;
  let uploadedFileUrl = null;

  try {
    // 1. Health Checks
    const h5000 = await axios.get(`${BACKEND}/api/health`);
    assert.strictEqual(h5000.data.database, 'connected', 'Backend must be connected to MongoDB');
    console.log('PASS 1 (Backend + MongoDB Health): connected');

    const h5001 = await axios.get(`${AI_URL}/health`);
    assert.strictEqual(h5001.data.capabilities.inferenceVerified, false);
    assert.strictEqual(h5001.data.capabilities.demoFallbackActive, true);
    console.log(`PASS 2 (Truthful Flask AI Health): mode=${h5001.data.capabilities.mode}, inferenceVerified=${h5001.data.capabilities.inferenceVerified}`);

    const f8080 = await axios.get(`${FRONTEND}/index.html`);
    assert.strictEqual(f8080.status, 200);
    console.log('PASS 3 (Frontend Serving): HTTP 200');

    // 2. Register Citizen A & Citizen B
    const regA = await axios.post(`${BACKEND}/api/auth/register`, {
      name: 'Test Citizen A',
      email: emailA,
      phone: '+91 98765 00001',
      password,
      confirmPassword: password,
    });
    assert.strictEqual(regA.status, 201);
    const tokenA = regA.data.data.token;
    assert(tokenA, 'Registration should return JWT token');

    const regB = await axios.post(`${BACKEND}/api/auth/register`, {
      name: 'Test Citizen B',
      email: emailB,
      phone: '+91 98765 00002',
      password,
      confirmPassword: password,
    });
    const tokenB = regB.data.data.token;
    console.log('PASS 4 (Registration + Auto-JWT): verified');

    // 3. Login valid & invalid
    const loginOk = await axios.post(`${BACKEND}/api/auth/login`, { email: emailA, password });
    assert.strictEqual(loginOk.status, 200);

    let login401 = false;
    try {
      await axios.post(`${BACKEND}/api/auth/login`, { email: emailA, password: 'WrongPassword1!' });
    } catch (e) {
      login401 = e.response && e.response.status === 401;
    }
    assert(login401, 'Invalid login must return 401');
    console.log('PASS 5 (Login Valid & 401 Invalid): verified');

    // 4. Cloud AI /predict fallback via Node /api/complaints/analyze
    const analyzeForm = new FormData();
    analyzeForm.append('image', TINY_JPEG, { filename: 'pothole.jpg', contentType: 'image/jpeg' });
    const analyzeRes = await axios.post(`${BACKEND}/api/complaints/analyze`, analyzeForm, {
      headers: { ...analyzeForm.getHeaders(), Authorization: `Bearer ${tokenA}` },
    });
    assert.strictEqual(analyzeRes.data.success, true);
    assert.strictEqual(analyzeRes.data.data.available, true);
    assert.strictEqual(analyzeRes.data.data.prediction.mode, 'demo-heuristic');
    console.log(`PASS 6 (Node -> Flask /predict Fallback): mode=${analyzeRes.data.data.prediction.mode}`);

    // 5. Submit Complaint with Image
    const subForm = new FormData();
    subForm.append('title', 'E2E Test Pothole on Main Road');
    subForm.append('category', 'Roads');
    subForm.append('address', 'E2E Main Road, Sector 14');
    subForm.append('latitude', '28.6139');
    subForm.append('longitude', '77.2090');
    subForm.append('description', 'Deep pothole near school crossing causing traffic slowdown.');
    subForm.append('image', TINY_JPEG, { filename: 'road.jpg', contentType: 'image/jpeg' });

    const subRes = await axios.post(`${BACKEND}/api/complaints`, subForm, {
      headers: { ...subForm.getHeaders(), Authorization: `Bearer ${tokenA}` },
    });
    assert.strictEqual(subRes.status, 201);
    createdComplaintId = subRes.data.data.complaintId;
    uploadedFileUrl = subRes.data.data.imageUrl;
    console.log(`PASS 7 (Complaint Submission + MongoDB Save): ${createdComplaintId}`);

    // 6. Upload Ownership Security (/uploads/:filename)
    let unauthStatus = null;
    try {
      await axios.get(`${BACKEND}${uploadedFileUrl}`);
    } catch (e) {
      unauthStatus = e.response && e.response.status;
    }
    assert.strictEqual(unauthStatus, 401, 'Unauthenticated /uploads must return 401');

    let otherUserStatus = null;
    try {
      await axios.get(`${BACKEND}${uploadedFileUrl}`, {
        headers: { Authorization: `Bearer ${tokenB}` },
      });
    } catch (e) {
      otherUserStatus = e.response && e.response.status;
    }
    assert.strictEqual(otherUserStatus, 403, 'Non-owner /uploads must return 403');

    const ownerImg = await axios.get(`${BACKEND}${uploadedFileUrl}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.strictEqual(ownerImg.status, 200, 'Owner /uploads must return 200');
    console.log('PASS 8 (/uploads Ownership Protection): 401 unauth, 403 other user, 200 owner');

    // 7. Duplicate Support Prevention
    const sup1 = await axios.post(
      `${BACKEND}/api/complaints/${createdComplaintId}/support`,
      {},
      { headers: { Authorization: `Bearer ${tokenB}` } }
    );
    assert.strictEqual(sup1.data.data.supportCount, 1);

    let supDup = false;
    try {
      await axios.post(
        `${BACKEND}/api/complaints/${createdComplaintId}/support`,
        {},
        { headers: { Authorization: `Bearer ${tokenB}` } }
      );
    } catch (e) {
      supDup = e.response && e.response.status === 409;
    }
    assert(supDup, 'Second support by same user must return 409');
    console.log('PASS 9 (Duplicate Support Prevention): 1st=200, 2nd=409');

    // 8. Admin Route Protection
    let admin403 = false;
    try {
      await axios.get(`${BACKEND}/api/admin/complaints`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      });
    } catch (e) {
      admin403 = e.response && e.response.status === 403;
    }
    assert(admin403, 'Citizen on /api/admin/complaints must return 403');
    console.log('PASS 10 (Admin RBAC): citizen blocked with 403');

    // 9. Citizen AI Assistant Tracking
    const chatRes = await axios.post(
      `${BACKEND}/api/assistant/chat`,
      { message: `Track my complaint ${createdComplaintId}`, language: 'en' },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    assert(chatRes.data.data.reply.includes(createdComplaintId));
    console.log('PASS 11 (Citizen Assistant Live Tracking): verified');

    // 10. Public Transparency & CSV Privacy
    const pubOv = await axios.get(`${BACKEND}/api/public/overview`);
    assert(pubOv.data.data.total >= 1);
    const pubCsv = await axios.get(`${BACKEND}/api/public/export.csv`);
    assert(!pubCsv.data.includes(emailA), 'Public CSV must not expose citizen email');
    console.log('PASS 12 (Public Transparency & CSV Privacy): verified');

    // 11. Admin Workflow (create temp admin, login, assign, status, priority, hotspots, insights, admin assistant)
    await mongoose.connect(process.env.MONGODB_URI);
    const User = require('../models/User');
    await User.create({
      name: 'E2E Test Admin',
      email: emailAdmin,
      phone: '+91 98765 99999',
      password,
      role: 'admin',
    });
    await mongoose.disconnect();

    const admLogin = await axios.post(`${BACKEND}/api/auth/login`, {
      email: emailAdmin,
      password,
    });
    const tokenAdmin = admLogin.data.data.token;

    const admList = await axios.get(`${BACKEND}/api/admin/complaints`, {
      headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    assert(admList.data.data.complaints.length >= 1);

    await axios.patch(
      `${BACKEND}/api/admin/complaints/${createdComplaintId}/assign`,
      { assignedTo: 'Road Maintenance Dept', note: 'Dispatched crew' },
      { headers: { Authorization: `Bearer ${tokenAdmin}` } }
    );
    await axios.patch(
      `${BACKEND}/api/admin/complaints/${createdComplaintId}/status`,
      { status: 'In Progress', note: 'Repair started' },
      { headers: { Authorization: `Bearer ${tokenAdmin}` } }
    );
    await axios.patch(
      `${BACKEND}/api/admin/complaints/${createdComplaintId}/priority`,
      { priority: 'High', note: 'Near school zone' },
      { headers: { Authorization: `Bearer ${tokenAdmin}` } }
    );

    const [hsRes, insRes, admChatRes, notifRes] = await Promise.all([
      axios.get(`${BACKEND}/api/admin/hotspots`, {
        headers: { Authorization: `Bearer ${tokenAdmin}` },
      }),
      axios.get(`${BACKEND}/api/admin/insights/overview`, {
        headers: { Authorization: `Bearer ${tokenAdmin}` },
      }),
      axios.post(
        `${BACKEND}/api/assistant/admin/chat`,
        { message: 'Show pending critical complaints' },
        { headers: { Authorization: `Bearer ${tokenAdmin}` } }
      ),
      axios.get(`${BACKEND}/api/notifications/my`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      }),
    ]);

    assert.strictEqual(hsRes.data.success, true);
    assert.strictEqual(insRes.data.success, true);
    assert.strictEqual(admChatRes.data.success, true);
    assert(notifRes.data.data.notifications.length >= 1, 'Citizen should receive status notifications');
    console.log('PASS 13 (Full Admin Workflow + Citizen Notifications): verified');
  } finally {
    // Cleanup synthetic test records
    if (process.env.MONGODB_URI) {
      await mongoose.connect(process.env.MONGODB_URI);
      const User = require('../models/User');
      const { Complaint } = require('../models/Complaint');
      const ComplaintSupport = require('../models/ComplaintSupport');
      const Notification = require('../models/Notification');
      await User.deleteMany({ email: { $in: [emailA, emailB, emailAdmin] } });
      if (createdComplaintId) {
        await Complaint.deleteMany({ complaintId: createdComplaintId });
        await ComplaintSupport.deleteMany({ complaintId: createdComplaintId });
        await Notification.deleteMany({ complaintId: createdComplaintId });
      }
      await mongoose.disconnect();
    }
    if (uploadedFileUrl) {
      const filePath = path.resolve(__dirname, '..', uploadedFileUrl.replace(/^\//, ''));
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
  }
}

run().catch((err) => {
  console.error('E2E_FAILED:', err.response ? err.response.data : err.message);
  process.exit(1);
});
