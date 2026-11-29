/**
 * Lightweight mocks/spies for injected sinks and filesystem callbacks.
 */
export function createLogSink() {
  const lines = [];
  return {
    lines,
    sink(line) {
      lines.push(line);
    },
    get lastLine() {
      return lines.at(-1);
    },
    get count() {
      return lines.length;
    },
  };
}

/**
 * Mock `unlink(path)` callback. `failingPaths` maps path -> error (or message).
 * Missing paths can be simulated by passing an error with code 'ENOENT'.
 */
export function createUnlinkMock({ failingPaths = new Map() } = {}) {
  const calls = [];
  return {
    calls,
    async fn(path) {
      calls.push(path);
      const failure = failingPaths.get(path);
      if (failure) throw failure instanceof Error ? failure : Object.assign(new Error(String(failure)), { code: 'EACCES' });
    },
  };
}

/** Create a trivial deferred promise for timeout tests. */
export function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
