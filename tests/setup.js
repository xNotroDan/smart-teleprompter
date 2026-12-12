import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";
import { Storage } from "happy-dom";

// Node 25 exposes a native localStorage getter without a backing file.
Object.defineProperty(globalThis, "localStorage", { value: new Storage(), configurable: true });

// Mock SpeechRecognition API (not available in jsdom)
class MockSpeechRecognition {
  constructor() {
    this.continuous = false;
    this.interimResults = false;
    this.lang = "en-US";
    this.onresult = null;
    this.onerror = null;
    this.onend = null;
  }
  start() {}
  stop() {}
  abort() {}
}

vi.stubGlobal("SpeechRecognition", MockSpeechRecognition);
vi.stubGlobal("webkitSpeechRecognition", MockSpeechRecognition);

// Mock scrollTo
vi.stubGlobal("scrollTo", vi.fn());
