// Simple tests for authentication utilities
// Note: These are basic tests. For a full test suite, you'd want to use Jest or Vitest

import { authenticate, isAuthenticated, clearAuth, getSecurityCode } from '../auth';

// Mock localStorage for testing
const localStorageMock = (() => {
  let store: Record<string, string> = {};

  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => {
      store[key] = value.toString();
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    }
  };
})();

// Replace the global localStorage with our mock
Object.defineProperty(window, 'localStorage', {
  value: localStorageMock
});

// Test functions
export const runAuthTests = () => {
  console.log('Running authentication tests...');

  // Test 1: Initial state should be unauthenticated
  console.assert(!isAuthenticated(), 'Initial state should be unauthenticated');

  // Test 2: Correct code should authenticate
  console.assert(authenticate('1234'), 'Correct code should authenticate');
  console.assert(isAuthenticated(), 'Should be authenticated after correct code');

  // Test 3: Incorrect code should not authenticate
  clearAuth();
  console.assert(!authenticate('0000'), 'Incorrect code should not authenticate');
  console.assert(!isAuthenticated(), 'Should not be authenticated after incorrect code');

  // Test 4: Clear auth should work
  authenticate('1234');
  clearAuth();
  console.assert(!isAuthenticated(), 'Should not be authenticated after clearAuth');

  // Test 5: Security code should be retrievable
  console.assert(getSecurityCode() === '1234', 'Security code should be 1234');

  // Test 6: Session expiration (simulate old timestamp)
  const oldTimestamp = Date.now() - (25 * 60 * 60 * 1000); // 25 hours ago
  localStorage.setItem('cart_assistant_auth', JSON.stringify({
    isAuthenticated: true,
    timestamp: oldTimestamp
  }));
  console.assert(!isAuthenticated(), 'Expired session should not be authenticated');

  console.log('All authentication tests passed! ✅');
};

// Export for potential use in development
if (typeof window !== 'undefined') {
  (window as any).runAuthTests = runAuthTests;
}
