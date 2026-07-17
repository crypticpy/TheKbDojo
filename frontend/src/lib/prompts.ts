// frontend/src/lib/prompts.ts

/**
 * AI Prompt Strings and Functions for KBDojo2
 * - Export named constants for static prompts
 * - Export parameterized functions for dynamic prompts
 * All prompts are centralized for clarity, consistency, and reuse.
 */

export const GENERATE_CITATION =
  "Generate an academic citation for this text in MLA and APA formats. Format clearly, labeling each style.";

export const SUMMARIZE =
  "Provide a concise summary of this text suitable for a knowledge base article. Focus on the main points and key takeaways. Use clear and simple language.";

export const EXTRACT_KEYWORDS =
  "Extract the most relevant keywords and key concepts from this text for tagging a knowledge base article. Format as a comma-separated list of 5-10 terms.";

export const BREAKDOWN_STEPS =
  "Break down this content into clear, sequential steps suitable for a knowledge base procedure. Number each step (1., 2., 3.) and use clear, concise action verbs. Start immediately with step 1.";

export const CREATE_WORKFLOW_DESCRIPTION =
  "Create a detailed workflow description from this content for a knowledge base article. Clearly define stages, decision points, inputs, and outputs. Use bullet points or numbered lists for clarity.";

export const CONVERT_TO_MERMAID =
  "Convert this content into Mermaid diagram syntax suitable for embedding into the tiptap editor. Create a flowchart (graph TD) or sequence diagram that accurately represents the process or concept described. Output ONLY the Mermaid code block starting with ```mermaid and ending with ```.";

export const CREATE_TEXT_FLOWCHART =
  "Create a textual representation of a flowchart based on this content, suitable for a knowledge base article. Use simple text and arrows (e.g., Step 1 -> Step 2 -> [Decision?] -> Yes -> Step 3a). Keep it concise.";

export const STRUCTURE_CONTENT =
  "Break down this content into a structured, easy-to-follow format (like numbered steps or clear bullet points) for a knowledge base article.";

export const EXPAND_CONTENT =
  "Expand this content with additional relevant details, examples, or explanations suitable for a comprehensive knowledge base article. Maintain the original meaning but enhance clarity and depth. Integrate the expansion smoothly with the original text.";

export const SIMPLIFY_LANGUAGE =
  "Simplify the language of this text to make it more accessible for a general audience reading a knowledge base article. Use plain language, shorter sentences, define jargon if present, and ensure key information is preserved. Replace the original text with the simplified version.";

export const GENERATE_TAGS =
  "Generate 5-10 relevant tags or keywords for this knowledge base article content, useful for categorization and search. Format ONLY as a comma-separated list (e.g., tag1, tag2, tag3).";

export const GENERATE_EDITORIAL_COMMENT =
  "Generate a thoughtful editorial comment or feedback on this selected text, suitable for internal review of a knowledge base article. Include 1-2 constructive suggestions or questions for improvement. Format as a single paragraph comment block.";

/**
 * Parameterized Prompts
 */

export const PARAPHRASE = (style: string) =>
  `Paraphrase this text to make it more ${style}, suitable for a knowledge base article. Ensure the core meaning is preserved.`;

export const FACT_CHECK = (statement: string) =>
  `Verify the factual accuracy of the following statement, providing corrections and sources if needed: "${statement}"`;

export const TRANSLATE_TEXT = (
  languages: string = "Spanish, French, German, Japanese, Chinese (Simplified)",
) =>
  `Translate this text into the following languages, clearly labeling each translation with the language name (e.g., 'Spanish:', 'French:'): ${languages}. Format for inclusion in a multilingual knowledge base article.`;

export const SUGGEST_RELATED_TOPICS = (selectedText: string) =>
  `Suggest 3-5 related topics, internal KB articles (if context allows), or external resources that would complement this content: "${selectedText}". Format as a bulleted list under a 'Related Links' heading, with brief descriptions of each link's relevance.`;

/**
 * (Optional) User-facing label templates, centralized if needed
 */
// export const USER_PROMPT_LABEL = (action: string, text: string) => `${action}: ${text}`;
