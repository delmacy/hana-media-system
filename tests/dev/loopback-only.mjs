// Preload for isolated Node tests only. Block TCP before DNS, including requests
// made through fetch, HTTPS and the database drivers. A swallowed error still fails CI.
import { Socket } from "node:net";

if (process.env.NODE_ENV !== "test" || process.env.APP_ENV === "production") {
  throw new Error("The isolated scenario requires a test environment");
}
const connect = Socket.prototype.connect;
Socket.prototype.connect = function (...args) {
  const [target, second] = Array.isArray(args[0]) ? args[0] : args;
  const host = typeof target === "object" ? target?.host : typeof second === "string" ? second : undefined;
  if (host != null && !["localhost", "127.0.0.1", "::1"].includes(host)) {
    process.exitCode = 1;
    throw new Error("External TCP blocked in DEV");
  }
  return connect.apply(this, args);
};
