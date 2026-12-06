const assert = require('assert');
const {
  generalizeCoord,
  sanitizePublicComplaint,
  buildPublicCsv,
} = require('../controllers/publicController');
const publicRoutes = require('../routes/publicRoutes');

function runTests() {
  // 1. Coordinate generalization rounds to 2 decimals (~1.1 km privacy)
  assert.strictEqual(generalizeCoord(28.613945), 28.61, 'Latitude should generalize to 2 decimals');
  assert.strictEqual(generalizeCoord(77.209021), 77.21, 'Longitude should generalize to 2 decimals');
  assert.strictEqual(generalizeCoord(null), null, 'Null coordinate stays null');
  console.log('PASS 1 (Coordinate Generalization): 28.613945 -> 28.61');

  // 2. Sanitizer strips all private/admin fields
  const rawComplaint = {
    complaintId: 'CIV-2026-00099',
    userId: '507f1f77bcf86cd799439011',
    name: 'Private Citizen',
    email: 'private@example.com',
    phone: '+91 99999 88888',
    adminRemarks: 'Internal municipal crew note',
    imageUrl: '/uploads/private-photo.jpg',
    statusHistory: [{ note: 'Internal audit' }],
    assignedTo: 'Officer X',
    category: 'Roads',
    description: 'Pothole near Central Market intersection causing slowdown.',
    location: {
      address: 'Central Market, Sector 14',
      latitude: 28.613945,
      longitude: 77.209021,
    },
    status: 'Resolved',
    priority: 'High',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-02T14:00:00.000Z',
  };

  const sanitized = sanitizePublicComplaint(rawComplaint);
  assert.strictEqual(sanitized.userId, undefined, 'userId must not be exposed');
  assert.strictEqual(sanitized.email, undefined, 'email must not be exposed');
  assert.strictEqual(sanitized.phone, undefined, 'phone must not be exposed');
  assert.strictEqual(sanitized.adminRemarks, undefined, 'adminRemarks must not be exposed');
  assert.strictEqual(sanitized.imageUrl, undefined, 'imageUrl must not be exposed');
  assert.strictEqual(sanitized.assignedTo, undefined, 'assignedTo must not be exposed');
  assert.strictEqual(sanitized.location.latitude, 28.61, 'Public latitude must be generalized');
  console.log('PASS 2 (Privacy Sanitizer): all private/admin fields stripped');

  // 3. CSV export excludes private data
  const csv = buildPublicCsv([rawComplaint]);
  assert(csv.includes('CIV-2026-00099'), 'CSV should include complaintId');
  assert(!csv.includes('private@example.com'), 'CSV must not include email');
  assert(!csv.includes('Internal municipal crew note'), 'CSV must not include adminRemarks');
  assert(!csv.includes('private-photo.jpg'), 'CSV must not include imageUrl');
  console.log('PASS 3 (CSV Export Privacy): verified');

  // 4. Public routes are strictly read-only (GET only)
  const routeMethods = publicRoutes.stack
    .filter((layer) => layer.route)
    .flatMap((layer) => Object.keys(layer.route.methods));
  const hasWriteMethod = routeMethods.some((m) => m !== 'get');
  assert.strictEqual(hasWriteMethod, false, 'Public routes must be GET-only');
  console.log(`PASS 4 (Read-Only Public Routes): ${routeMethods.length} GET endpoints verified`);
}

runTests();
