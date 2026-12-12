/// <reference types="vite/client" />

/** Build-time git info injected by vite.config.ts `define` (branch + tag/short sha). */
declare const __GIT_BRANCH__: string;
declare const __GIT_VERSION__: string;
