import test, { describe } from 'node:test';
import assert from 'node:assert/strict';

const ACCOUNT_BASE = process.env.ACCOUNT_BASE_URL ?? 'http://localhost:9000/api/account';
const AUTH_BASE = process.env.AUTH_BASE_URL ?? 'http://localhost:9001/api/auth';
const TRANSACTION_BASE = process.env.TRANSACTION_BASE_URL ?? 'http://localhost:9002/api/transaction';

const runSuffix = Date.now().toString().slice(-6);

async function httpJson(url, options = {}) {
  const headers = {
    ...(options.body !== undefined ? { 'content-type': 'application/json' } : {}),
    ...options.headers,
  };

  const response = await fetch(url, {
    ...options,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  return { status: response.status, data };
}

async function waitForCondition(checkFn, { timeoutMs = 30000, intervalMs = 500, description = 'condition' } = {}) {
  const deadline = Date.now() + timeoutMs;
  let lastValue;

  while (Date.now() < deadline) {
    lastValue = await checkFn();
    if (lastValue?.done) {
      return lastValue.value;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  throw new Error(`Timed out waiting for ${description}. Last observed value: ${JSON.stringify(lastValue?.value)}`);
}

describe('Microservices Integration Tests', () => {
  const user1Credentials = {
    login: `u1_${runSuffix}`,
    password: 'StrongPassword123!',
    phone: `79001${runSuffix}`,
    firstName: 'Ivan',
    lastName: 'Petrov',
  };

  const user2Credentials = {
    login: `u2_${runSuffix}`,
    password: 'StrongPassword456!',
    phone: `79002${runSuffix}`,
    firstName: 'Anna',
    lastName: 'Sidorova',
  };

  let user1Id;
  let user2Id;
  let refreshToken;

  describe('Swagger / OpenAPI availability', () => {
    test('all services expose OpenAPI JSON with relative server paths', async () => {
      const services = [
        { name: 'account', url: `${ACCOUNT_BASE}/docs-json`, expectedServer: '/api/account' },
        { name: 'auth', url: `${AUTH_BASE}/docs-json`, expectedServer: '/api/auth' },
        { name: 'transaction', url: `${TRANSACTION_BASE}/docs-json`, expectedServer: '/api/transaction' },
      ];

      for (const svc of services) {
        const res = await httpJson(svc.url);
        assert.equal(res.status, 200, `${svc.name} docs-json should return 200`);
        assert.equal(
          res.data?.servers?.[0]?.url,
          svc.expectedServer,
          `${svc.name} Swagger server URL should be relative (${svc.expectedServer})`,
        );
      }
    });
  });

  describe('Account service', () => {
    test('creates users and rejects duplicates', async () => {
      const create1 = await httpJson(`${ACCOUNT_BASE}/user`, {
        method: 'POST',
        body: user1Credentials,
      });
      assert.equal(create1.status, 201);
      assert.ok(create1.data.userId, 'user1Id should be returned');
      assert.equal(create1.data.login, user1Credentials.login);
      assert.equal(create1.data.balance, '0');
      assert.equal(create1.data.passwordHash, undefined, 'passwordHash must not be exposed');
      user1Id = create1.data.userId;

      const duplicate = await httpJson(`${ACCOUNT_BASE}/user`, {
        method: 'POST',
        body: user1Credentials,
      });
      assert.equal(duplicate.status, 409);

      const create2 = await httpJson(`${ACCOUNT_BASE}/user`, {
        method: 'POST',
        body: user2Credentials,
      });
      assert.equal(create2.status, 201);
      assert.ok(create2.data.userId, 'user2Id should be returned');
      user2Id = create2.data.userId;
    });

    test('fetches, filters, verifies password, and updates user', async () => {
      const byId = await httpJson(`${ACCOUNT_BASE}/user/${user1Id}`);
      assert.equal(byId.status, 200);
      assert.equal(byId.data.login, user1Credentials.login);

      const filtered = await httpJson(`${ACCOUNT_BASE}/user?logins=${encodeURIComponent(user1Credentials.login)}`);
      assert.equal(filtered.status, 200);
      assert.equal(filtered.data.total, 1);
      assert.equal(filtered.data.items[0].userId, user1Id);

      const verifyOk = await httpJson(
        `${ACCOUNT_BASE}/user/verification?login=${encodeURIComponent(user1Credentials.login)}&password=${encodeURIComponent(user1Credentials.password)}`,
      );
      assert.equal(verifyOk.status, 200);
      assert.equal(verifyOk.data, true);

      const verifyBad = await httpJson(
        `${ACCOUNT_BASE}/user/verification?login=${encodeURIComponent(user1Credentials.login)}&password=WrongPassword`,
      );
      assert.equal(verifyBad.status, 200);
      assert.equal(verifyBad.data, false);

      const patch = await httpJson(`${ACCOUNT_BASE}/user/${user1Id}`, {
        method: 'PATCH',
        body: { firstName: 'UpdatedIvan' },
      });
      assert.equal(patch.status, 200);

      const afterPatch = await httpJson(`${ACCOUNT_BASE}/user/${user1Id}`);
      assert.equal(afterPatch.status, 200);
      assert.equal(afterPatch.data.firstName, 'UpdatedIvan');
    });
  });

  describe('Auth service (HTTP -> Account + Redis + JWT)', () => {
    test('rejects invalid credentials and issues/refreshes JWT tokens for valid user', async () => {
      const badLogin = await httpJson(`${AUTH_BASE}/login`, {
        method: 'POST',
        body: { login: user1Credentials.login, password: 'WrongPassword' },
      });
      assert.equal(badLogin.status, 401);

      const login = await httpJson(`${AUTH_BASE}/login`, {
        method: 'POST',
        body: { login: user1Credentials.login, password: user1Credentials.password },
      });
      assert.equal(login.status, 201);
      assert.equal(typeof login.data.access, 'string');
      assert.equal(typeof login.data.refresh, 'string');
      refreshToken = login.data.refresh;

      const refreshed = await httpJson(`${AUTH_BASE}/refresh/token`, {
        method: 'POST',
        body: { refresh: refreshToken },
      });
      assert.equal(refreshed.status, 201);
      assert.equal(typeof refreshed.data.access, 'string');
      assert.equal(typeof refreshed.data.refresh, 'string');

      const badRefresh = await httpJson(`${AUTH_BASE}/refresh/token`, {
        method: 'POST',
        body: { refresh: 'invalid.jwt.token' },
      });
      assert.equal(badRefresh.status, 401);
    });
  });

  describe('Transaction service & Kafka Saga (DEPOSIT, WITHDRAWL, TRANSFER)', () => {
    test('processes DEPOSIT via Kafka and updates account balance', async () => {
      const created = await httpJson(`${TRANSACTION_BASE}`, {
        method: 'POST',
        body: {
          userId: user1Id,
          amount: '1000',
          transactionType: 'DEPOSIT',
        },
      });
      assert.equal(created.status, 201);
      assert.ok(created.data.id);

      const completed = await waitForCondition(
        async () => {
          const res = await httpJson(`${TRANSACTION_BASE}/${created.data.id}`);
          return { done: res.data?.status === 'COMPLETED', value: res.data };
        },
        { description: 'DEPOSIT transaction COMPLETED' },
      );
      assert.equal(completed.status, 'COMPLETED');

      const accountAfter = await httpJson(`${ACCOUNT_BASE}/user/${user1Id}`);
      assert.equal(accountAfter.status, 200);
      assert.equal(accountAfter.data.balance, '1000');
    });

    test('processes WITHDRAWL and fails when funds are insufficient', async () => {
      const withdrawOk = await httpJson(`${TRANSACTION_BASE}`, {
        method: 'POST',
        body: {
          userId: user1Id,
          amount: '300',
          transactionType: 'WITHDRAWL',
        },
      });
      assert.equal(withdrawOk.status, 201);

      await waitForCondition(
        async () => {
          const res = await httpJson(`${TRANSACTION_BASE}/${withdrawOk.data.id}`);
          return { done: res.data?.status === 'COMPLETED', value: res.data };
        },
        { description: 'WITHDRAWL transaction COMPLETED' },
      );

      const balanceAfterWithdraw = await httpJson(`${ACCOUNT_BASE}/user/${user1Id}`);
      assert.equal(balanceAfterWithdraw.data.balance, '700');

      const withdrawFail = await httpJson(`${TRANSACTION_BASE}`, {
        method: 'POST',
        body: {
          userId: user1Id,
          amount: '99999',
          transactionType: 'WITHDRAWL',
        },
      });
      assert.equal(withdrawFail.status, 201);

      const failedTx = await waitForCondition(
        async () => {
          const res = await httpJson(`${TRANSACTION_BASE}/${withdrawFail.data.id}`);
          return { done: res.data?.status === 'FAILED', value: res.data };
        },
        { description: 'insufficient-funds WITHDRAWL transaction FAILED' },
      );
      assert.equal(failedTx.status, 'FAILED');

      const balanceUnchanged = await httpJson(`${ACCOUNT_BASE}/user/${user1Id}`);
      assert.equal(balanceUnchanged.data.balance, '700');
    });

    test('processes TRANSFER between users and validates recipient', async () => {
      const missingRecipient = await httpJson(`${TRANSACTION_BASE}`, {
        method: 'POST',
        body: {
          userId: user1Id,
          amount: '100',
          transactionType: 'TRANSFER',
        },
      });
      assert.equal(missingRecipient.status, 400);

      const transfer = await httpJson(`${TRANSACTION_BASE}`, {
        method: 'POST',
        body: {
          userId: user1Id,
          recipient: user2Id,
          amount: '200',
          transactionType: 'TRANSFER',
        },
      });
      assert.equal(transfer.status, 201);

      await waitForCondition(
        async () => {
          const res = await httpJson(`${TRANSACTION_BASE}/${transfer.data.id}`);
          return { done: res.data?.status === 'COMPLETED', value: res.data };
        },
        { description: 'TRANSFER source transaction COMPLETED' },
      );

      const recipientAfter = await waitForCondition(
        async () => {
          const res = await httpJson(`${ACCOUNT_BASE}/user/${user2Id}`);
          return { done: res.data?.balance === '200', value: res.data };
        },
        { description: 'TRANSFER recipient balance updated to 200' },
      );
      assert.equal(recipientAfter.balance, '200');

      const senderAfter = await httpJson(`${ACCOUNT_BASE}/user/${user1Id}`);
      assert.equal(senderAfter.data.balance, '500');

      const list = await httpJson(`${TRANSACTION_BASE}?userIds=${encodeURIComponent(user1Id)}`);
      assert.equal(list.status, 200);
      assert.ok(list.data.total >= 4, `expected at least 4 transactions for user1, got ${list.data.total}`);
    });
  });

  describe('Soft delete & auth invalidation', () => {
    test('soft-deletes user and prevents further lookup or login', async () => {
      const del = await httpJson(`${ACCOUNT_BASE}/user/${user1Id}`, {
        method: 'DELETE',
      });
      assert.equal(del.status, 200);

      const getDeleted = await httpJson(`${ACCOUNT_BASE}/user/${user1Id}`);
      assert.equal(getDeleted.status, 404);

      const loginDeleted = await httpJson(`${AUTH_BASE}/login`, {
        method: 'POST',
        body: { login: user1Credentials.login, password: user1Credentials.password },
      });
      assert.equal(loginDeleted.status, 401);
    });
  });
});
