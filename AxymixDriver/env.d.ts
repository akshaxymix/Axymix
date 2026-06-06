// Expo Metro inlines EXPO_PUBLIC_* variables at build time.
// This declaration silences the TypeScript "process not defined" error.
declare const process: {
  env: {
    EXPO_PUBLIC_API_URL?: string;
    NODE_ENV?: string;
    [key: string]: string | undefined;
  };
};
