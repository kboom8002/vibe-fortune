import { checkOutputSafety, type SafetyFlag } from "@/lib/safety";

const SENTENCE_BOUNDARY_RE = /([.!?\n。！？])/;

/**
 * Buffers streamed LLM tokens to sentence boundaries (or bounded windows)
 * and applies `checkOutputSafety` BEFORE forwarding chunks to SSE clients,
 * preventing un-sanitized deterministic predictions from ever leaking to the browser.
 */
export class SentenceSafetyBuffer {
  private pending = "";

  push(token: string): { emit: string; flags: SafetyFlag[] } {
    if (!token) {
      return { emit: "", flags: [] };
    }
    this.pending += token;

    let readyPrefix = "";
    // Flush complete sentences whenever punctuation/newline is encountered
    let match = SENTENCE_BOUNDARY_RE.exec(this.pending);
    while (match && match.index >= 0) {
      const cutEnd = match.index + match[0].length;
      readyPrefix += this.pending.slice(0, cutEnd);
      this.pending = this.pending.slice(cutEnd);
      match = SENTENCE_BOUNDARY_RE.exec(this.pending);
    }

    // If a single run-on sentence grows too long without punctuation, flush on whitespace/limit
    if (!readyPrefix && this.pending.length >= 120) {
      const lastSpace = this.pending.lastIndexOf(" ", 120);
      const cutAt = lastSpace >= 40 ? lastSpace + 1 : 120;
      readyPrefix = this.pending.slice(0, cutAt);
      this.pending = this.pending.slice(cutAt);
    }

    if (!readyPrefix) {
      return { emit: "", flags: [] };
    }

    return this.sanitizeSegment(readyPrefix, true);
  }

  flush(): { emit: string; flags: SafetyFlag[] } {
    if (!this.pending) {
      return { emit: "", flags: [] };
    }
    const remainder = this.pending;
    this.pending = "";
    return this.sanitizeSegment(remainder, false);
  }

  private sanitizeSegment(
    segment: string,
    ignoreMissingBoundary: boolean
  ): { emit: string; flags: SafetyFlag[] } {
    const res = checkOutputSafety(segment);
    const filteredFlags = ignoreMissingBoundary
      ? res.flags.filter((f) => f.type !== "missing_boundary")
      : res.flags;
    return {
      emit: res.sanitizedOutput ?? segment,
      flags: filteredFlags,
    };
  }
}
