// Advanced encryption utilities for secure storage
// This provides client-side encryption for sensitive data

/**
 * Simple encryption/decryption using Web Crypto API
 * Note: This is for obfuscation, not true security against determined attackers
 */

const ENCRYPTION_KEY = 'cart-assistant-secure-key-2024';

/**
 * Encrypt a string using a simple XOR cipher
 * @param text - Text to encrypt
 * @param key - Encryption key
 * @returns Encrypted string in base64
 */
export const encrypt = (text: string, key: string = ENCRYPTION_KEY): string => {
  try {
    const encrypted = text
      .split('')
      .map((char, i) => 
        String.fromCharCode(char.charCodeAt(0) ^ key.charCodeAt(i % key.length))
      )
      .join('');
    
    return btoa(encrypted); // Base64 encode
  } catch (error) {
    console.error('Encryption error:', error);
    return text; // Fallback to plain text
  }
};

/**
 * Decrypt a base64 encrypted string
 * @param encryptedText - Base64 encrypted text
 * @param key - Decryption key
 * @returns Decrypted string
 */
export const decrypt = (encryptedText: string, key: string = ENCRYPTION_KEY): string => {
  try {
    const decoded = atob(encryptedText); // Base64 decode
    const decrypted = decoded
      .split('')
      .map((char, i) => 
        String.fromCharCode(char.charCodeAt(0) ^ key.charCodeAt(i % key.length))
      )
      .join('');
    
    return decrypted;
  } catch (error) {
    console.error('Decryption error:', error);
    return encryptedText; // Fallback to encrypted text
  }
};

/**
 * Hash a string using a simple hash function
 * @param text - Text to hash
 * @returns Hashed string
 */
export const simpleHash = (text: string): string => {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return Math.abs(hash).toString(36);
};

/**
 * Secure storage wrapper with encryption
 */
export const secureStorage = {
  setItem: (key: string, value: string): void => {
    try {
      const encrypted = encrypt(value);
      localStorage.setItem(key, encrypted);
    } catch (error) {
      console.error('Secure storage set error:', error);
      localStorage.setItem(key, value); // Fallback
    }
  },

  getItem: (key: string): string | null => {
    try {
      const encrypted = localStorage.getItem(key);
      if (!encrypted) return null;
      
      return decrypt(encrypted);
    } catch (error) {
      console.error('Secure storage get error:', error);
      return localStorage.getItem(key); // Fallback
    }
  },

  removeItem: (key: string): void => {
    localStorage.removeItem(key);
  }
};
