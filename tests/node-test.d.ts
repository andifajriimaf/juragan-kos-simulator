declare module 'node:test' {
  export interface TestContext {
    name: string;
    readonly mock: {
      readonly timers: {
        enable(options: { apis: ('setTimeout' | 'Date')[]; now?: number | Date }): void;
        tick(milliseconds: number): void;
        reset(): void;
      };
    };
    after(fn: () => void | Promise<void>): void;
    test(name: string, fn: (t: TestContext) => void | Promise<void>): Promise<void>;
  }
  export function test(name: string, fn: (t: TestContext) => void | Promise<void>): Promise<void>;
  export function describe(name: string, fn: () => void | Promise<void>): Promise<void>;
  export function it(name: string, fn: (t: TestContext) => void | Promise<void>): Promise<void>;
  export default test;
}

declare module 'node:assert/strict' {
  function assert(value: unknown, message?: string | Error): asserts value;
  namespace assert {
    function ok(value: unknown, message?: string | Error): asserts value;
    function equal<T>(actual: unknown, expected: T, message?: string | Error): asserts actual is T;
    function notEqual(actual: unknown, expected: unknown, message?: string | Error): void;
    function strictEqual<T>(actual: unknown, expected: T, message?: string | Error): asserts actual is T;
    function notStrictEqual(actual: unknown, expected: unknown, message?: string | Error): void;
    function deepEqual<T>(actual: unknown, expected: T, message?: string | Error): asserts actual is T;
    function notDeepEqual(actual: unknown, expected: unknown, message?: string | Error): void;
    function match(string: string, regexp: RegExp, message?: string | Error): void;
    function doesNotMatch(string: string, regexp: RegExp, message?: string | Error): void;
    function throws(fn: () => unknown, error?: unknown, message?: string | Error): void;
    function doesNotThrow(fn: () => unknown, message?: string | Error): void;
    function fail(message?: string | Error): never;
  }
  export default assert;
}

declare module 'node:fs' {
  export function readFileSync(path: string): Uint8Array;
  export function readFileSync(path: string, encoding: 'utf8' | 'latin1'): string;
  export interface Dirent {
    name: string;
    isDirectory(): boolean;
    isFile(): boolean;
  }
  export function readdirSync(path: string, options: { withFileTypes: true }): Dirent[];
}

declare module 'node:path' {
  export function resolve(...paths: string[]): string;
  export function join(...paths: string[]): string;
}
