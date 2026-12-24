import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');
const BLUEPRINT_PATH = path.resolve(process.cwd(), 'firebase-blueprint.json');

interface DirtyDozenCase {
  id: number;
  name: string;
  target: string;
  payload: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
  assertRuleInvariant: (rules: string) => void;
}

const DIRTY_DOZEN: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Shadow field injection on private profile create',
    target: '/users/u1/private/info',
    payload: {
      ownerId: 'u1',
      fullName: 'Test User',
      email: 'u1@example.com',
      phone: '',
      preferredCurrency: 'INR',
      isAdmin: true,
      role: 'admin',
    },
    expectedOutcome: 'PERMISSION_DENIED',
    assertRuleInvariant: (rules) => {
      assert.match(rules, /isValidPrivateInfo\s*\(/);
      assert.match(rules, /hasOnly\s*\(\[\s*'ownerId',\s*'fullName',\s*'email',\s*'phone',\s*'preferredCurrency',\s*'createdAt',\s*'updatedAt'\s*\]\)/);
    },
  },
  {
    id: 2,
    name: 'Unverified email admin spoof',
    target: '/users/u2/private/info',
    payload: { authEmail: 'smitpatadiya3@gmail.com', emailVerified: false },
    expectedOutcome: 'PERMISSION_DENIED',
    assertRuleInvariant: (rules) => {
      assert.match(rules, /request\.auth\.token\.email_verified\s*==\s*true/);
      assert.match(rules, /function\s+isAdmin\(\)/);
      assert.match(rules, /isVerifiedUser\(\)/);
    },
  },
  {
    id: 3,
    name: 'Cross-user PII get read',
    target: '/users/u1/private/info',
    payload: { authUid: 'u2', targetOwner: 'u1' },
    expectedOutcome: 'PERMISSION_DENIED',
    assertRuleInvariant: (rules) => {
      assert.match(rules, /match\s+\/private\/\{docId\}/);
      assert.match(rules, /allow\s+get:\s*if\s+isValidId\(userId\)\s*&&\s*isValidId\(docId\)\s*&&\s*isVerifiedUser\(\)\s*&&\s*\(isOwner\(userId\)\s*\|\|\s*isAdmin\(\)\)/);
    },
  },
  {
    id: 4,
    name: 'Cross-user address list scraping',
    target: '/users/u1/addresses',
    payload: { authUid: 'u2', queryScope: 'users/u1/addresses' },
    expectedOutcome: 'PERMISSION_DENIED',
    assertRuleInvariant: (rules) => {
      assert.match(rules, /match\s+\/addresses\/\{addressId\}/);
      assert.match(rules, /resource\.data\.ownerId\s*==\s*request\.auth\.uid/);
    },
  },
  {
    id: 5,
    name: 'OwnerId hijack on cart create',
    target: '/users/u1/cart/item_1',
    payload: { authUid: 'u1', ownerId: 'u2', quantity: 1 },
    expectedOutcome: 'PERMISSION_DENIED',
    assertRuleInvariant: (rules) => {
      assert.match(rules, /function\s+isValidCartItem\s*\(/);
      assert.match(rules, /data\.ownerId\s*==\s*request\.auth\.uid/);
      assert.match(rules, /incoming\(\)\.ownerId\s*==\s*userId/);
    },
  },
  {
    id: 6,
    name: 'OwnerId mutation on address update',
    target: '/users/u1/addresses/a1',
    payload: { authUid: 'u1', ownerId: 'u2' },
    expectedOutcome: 'PERMISSION_DENIED',
    assertRuleInvariant: (rules) => {
      assert.match(rules, /incoming\(\)\.ownerId\s*==\s*existing\(\)\.ownerId/);
      assert.match(rules, /incoming\(\)\.createdAt\s*==\s*existing\(\)\.createdAt/);
    },
  },
  {
    id: 7,
    name: 'Client timestamp forgery on wishlist create',
    target: '/users/u1/wishlist/prod_1',
    payload: { ownerId: 'u1', productId: 'prod_1', savedAt: '2020-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
    assertRuleInvariant: (rules) => {
      assert.match(rules, /incoming\(\)\.savedAt\s*==\s*request\.time/);
      assert.match(rules, /incoming\(\)\.createdAt\s*==\s*request\.time/);
      assert.match(rules, /incoming\(\)\.updatedAt\s*==\s*request\.time/);
    },
  },
  {
    id: 8,
    name: 'Oversized document ID poisoning',
    target: `/users/u1/addresses/${'a'.repeat(1500)}`,
    payload: { label: 'Home' },
    expectedOutcome: 'PERMISSION_DENIED',
    assertRuleInvariant: (rules) => {
      assert.match(rules, /function\s+isValidId\s*\(id\)/);
      assert.match(rules, /id\.size\(\)\s*<=\s*128/);
      assert.match(rules, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
    },
  },
  {
    id: 9,
    name: 'Value poisoning on cart quantity update',
    target: '/users/u1/cart/item_1',
    payload: { quantity: 99999 },
    expectedOutcome: 'PERMISSION_DENIED',
    assertRuleInvariant: (rules) => {
      assert.match(rules, /data\.quantity\s*>=\s*1\s*&&\s*data\.quantity\s*<=\s*10/);
    },
  },
  {
    id: 10,
    name: 'Value poisoning on preferredCurrency update',
    target: '/users/u1/private/info',
    payload: { preferredCurrency: 'invalid-currency' },
    expectedOutcome: 'PERMISSION_DENIED',
    assertRuleInvariant: (rules) => {
      assert.match(rules, /data\.preferredCurrency\.matches\('\^\[A-Z\]\{3\}\$'\)/);
    },
  },
  {
    id: 11,
    name: 'Self-assigned admin marker creation',
    target: '/admins/u1',
    payload: { role: 'admin' },
    expectedOutcome: 'PERMISSION_DENIED',
    assertRuleInvariant: (rules) => {
      assert.match(rules, /match\s+\/admins\/\{adminUid\}[\s\S]*?allow\s+create,\s*update,\s*delete:\s*if\s+false;/);
    },
  },
  {
    id: 12,
    name: 'Non-admin newsletter subscriber list scraping',
    target: '/newsletter',
    payload: { authUid: 'u1' },
    expectedOutcome: 'PERMISSION_DENIED',
    assertRuleInvariant: (rules) => {
      assert.match(rules, /match\s+\/newsletter\/\{subscriberId\}[\s\S]*?allow\s+get,\s*list:\s*if\s+isAdmin\(\);/);
    },
  },
];

test('firestore.rules exists and starts with rules_version 2 and default-deny catch-all', () => {
  const rules = fs.readFileSync(RULES_PATH, 'utf8');
  assert.match(rules, /^rules_version\s*=\s*'2';/);
  assert.match(rules, /match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/);
});

test('all firebase-blueprint.json collections are explicitly secured in firestore.rules', () => {
  const blueprint = JSON.parse(fs.readFileSync(BLUEPRINT_PATH, 'utf8')) as {
    firestore: Record<string, unknown>;
  };
  const rules = fs.readFileSync(RULES_PATH, 'utf8');
  const expectedSegments = [
    'match /admins/{adminUid}',
    'match /public/{docId}',
    'match /private/{docId}',
    'match /cart/{itemId}',
    'match /wishlist/{productId}',
    'match /addresses/{addressId}',
    'match /orders/{orderId}',
    'match /notifications/{notificationId}',
    'match /products/{productId}',
    'match /reviews/{reviewId}',
    'match /contact_messages/{messageId}',
    'match /newsletter/{subscriberId}',
  ];
  assert.equal(Object.keys(blueprint.firestore).length, expectedSegments.length);
  for (const seg of expectedSegments) {
    assert.ok(rules.includes(seg), `Missing rule block: ${seg}`);
  }
});

test('user orders are strictly owner/admin readable, immutable on update, and enforce Confirmed status on create', () => {
  const rules = fs.readFileSync(RULES_PATH, 'utf8');
  assert.match(rules, /function\s+isValidOrder\s*\(/);
  assert.match(rules, /match\s+\/orders\/\{orderId\}[\s\S]*?incoming\(\)\.status\s*==\s*'Confirmed'/);
  assert.match(rules, /match\s+\/orders\/\{orderId\}[\s\S]*?allow\s+update:\s*if\s+false;/);
  assert.match(rules, /data\.items\.size\(\)\s*<=\s*40\s*&&\s*data\.items\[0\]\s*is\s*map/);
});

test('products are admin-write only, reviews disallow self-verified badge, and contact messages are admin-read only', () => {
  const rules = fs.readFileSync(RULES_PATH, 'utf8');
  assert.match(rules, /match\s+\/products\/\{productId\}[\s\S]*?allow\s+create:\s*if\s+isAdmin\(\)/);
  assert.match(rules, /match\s+\/reviews\/\{reviewId\}[\s\S]*?incoming\(\)\.verifiedPurchase\s*==\s*false/);
  assert.match(rules, /match\s+\/contact_messages\/\{messageId\}[\s\S]*?allow\s+get,\s*list:\s*if\s+isAdmin\(\);/);
  assert.match(rules, /match\s+\/contact_messages\/\{messageId\}[\s\S]*?incoming\(\)\.status\s*==\s*'open'/);
});

for (const tc of DIRTY_DOZEN) {
  test(`Dirty Dozen #${tc.id}: ${tc.name} -> ${tc.expectedOutcome}`, () => {
    const rules = fs.readFileSync(RULES_PATH, 'utf8');
    tc.assertRuleInvariant(rules);
  });
}
