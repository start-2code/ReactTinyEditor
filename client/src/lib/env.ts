// Environment variables configuration
export const getEnvVar = (key: string): string => {
  const value = import.meta.env[`VITE_${key}`];
  if (value === undefined) {
    console.warn(`Environment variable VITE_${key} is not defined`);
    return '';
  }
  return value;
};

// Define process for runtime error plugin
declare global {
  interface Window {
    process: {
      env: {
        NODE_ENV: string;
      };
    };
  }
}

if (typeof window !== 'undefined' && !window.process) {
  window.process = {
    env: {
      NODE_ENV: import.meta.env.MODE,
    },
  };
}

// Export commonly used environment variables
export const ENV = {
  API_URL: import.meta.env.VITE_API_URL || '',
  NODE_ENV: import.meta.env.MODE,
  DEV: import.meta.env.DEV,
  PROD: import.meta.env.PROD,
};