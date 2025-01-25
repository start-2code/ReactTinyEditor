// Environment variables configuration
export const getEnvVar = (key: string): string => {
  const value = import.meta.env[`VITE_${key}`];
  if (value === undefined) {
    console.warn(`Environment variable VITE_${key} is not defined`);
    return '';
  }
  return value;
};

// Process polyfill for Vite runtime error plugin
// @ts-ignore - Required for runtime error plugin
if (typeof window !== 'undefined' && !window.process) {
  Object.defineProperty(window, 'process', {
    value: {
      env: {
        NODE_ENV: import.meta.env.MODE,
      },
      // Add other required process properties
      title: 'browser',
      browser: true,
      version: '',
      versions: {},
      platform: 'browser',
    },
    writable: true,
    enumerable: true,
    configurable: true
  });
}

// Export commonly used environment variables
export const ENV = {
  API_URL: import.meta.env.VITE_API_URL || '',
  NODE_ENV: import.meta.env.MODE,
  DEV: import.meta.env.DEV,
  PROD: import.meta.env.PROD,
};