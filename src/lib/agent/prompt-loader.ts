import {
  clearPromptRegistryCache,
  getPromptRegistry,
  loadPrompt as loadPromptFromRegistry,
} from "@/lib/prompt-registry";

/**
 * Unified Prompt Loader delegating to the canonical `prompts/registry.yaml` registry.
 * Server-side only (uses Node.js fs module via `@/lib/prompt-registry`).
 */
export function loadPrompt(name: string): string {
  const registry = getPromptRegistry();
  if (!registry.has(name)) {
    throw new Error(
      `[PromptLoader] Unknown prompt name: "${name}". ` +
        `Available prompts: ${Array.from(registry.keys()).join(", ")}`
    );
  }

  return loadPromptFromRegistry(name).content;
}

/**
 * Clear the prompt cache. Useful for testing or hot-reloading prompts.
 */
export function clearPromptCache(): void {
  clearPromptRegistryCache();
}
