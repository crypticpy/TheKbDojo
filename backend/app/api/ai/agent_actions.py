# backend/app/api/ai/agent_actions.py
"""Prompt builders for agent-action and review endpoints (WP-5.2).

Relocated from the legacy ``api/agents`` router tree so the smart-router
surface owns them: per-action prompts for ``/agent-action``, the shared
full-document-review instruction, and the empty-result fallback.
"""

from fastapi import HTTPException

from ...models.ai_models import AgentActionRequest, AgentContent, AgentContentFormat


def create_prompt_for_action(payload: AgentActionRequest) -> str:
    """Create the appropriate prompt for a given agent action."""
    action = payload.action

    # Text-based actions that require selected text
    text_actions = ["add_note", "add_warning", "add_notice", "format_table", "format_code"]
    if action in text_actions and not payload.selected_text:
        raise HTTPException(status_code=400, detail=f"Missing 'selected_text' for {action} action.")

    # Prompt-based actions
    prompt_actions = ["generate_code", "research", "generate_section"]
    if action in prompt_actions and not payload.prompt:
        raise HTTPException(status_code=400, detail=f"Missing 'prompt' for {action} action.")

    # Content-based actions
    if action == "generate_faqs" and not payload.full_content:
        raise HTTPException(
            status_code=400, detail="Missing 'full_content' for generate_faqs action."
        )

    # Create the appropriate prompt based on action type
    if action == "add_note":
        return (
            "Generate a concise note summarizing the key points of the "
            "following text and use the 'add_kb_note' tool to format it. "
            "Provide the summary as the 'note_content' argument.\n\n"
            f"Selected Text:\n{payload.selected_text}"
        )
    elif action == "add_warning":
        return (
            "Analyze the following text for potential risks or important "
            "considerations. Generate a concise warning message and use the "
            "'add_kb_warning' tool to format it. Provide the warning message "
            f"as the 'warning_content' argument.\n\n"
            f"Selected Text:\n{payload.selected_text}"
        )
    elif action == "add_notice":
        return (
            "Analyze the following text and generate a concise informational "
            "notice based on its content. Use the 'add_kb_notice' tool to "
            "format it. Provide the notice message as the 'notice_content' "
            f"argument.\n\nSelected Text:\n{payload.selected_text}"
        )
    elif action == "format_table":
        return (
            "Analyze the following selected text. If it contains structured "
            "data (like lists, key-value pairs, CSV-like lines), generate "
            "appropriate headers and data rows. Then, format the result into "
            "a well-structured HTML table using the 'format_as_table' tool. "
            "If the text is unstructured prose, attempt to extract key "
            "information and present it in a simple two-column table.\n\n"
            f"Selected Text:\n{payload.selected_text}"
        )
    elif action == "format_code":
        lang_hint = ""
        if payload.language_hint:
            lang_hint = f" using the language hint '{payload.language_hint}'"
        return (
            "Format the following code snippet as an HTML code block using "
            f"the 'format_code_block' tool{lang_hint}.\n\n"
            f"Selected Text:\n{payload.selected_text}"
        )
    elif action == "generate_code":
        return (
            "Generate a code snippet or command based on the following prompt "
            "and format it using the 'generate_code_command' tool.\n\n"
            f"Prompt:\n{payload.prompt}"
        )
    elif action == "research":
        return (
            "Perform a web search to research the following query. "
            "Use the 'advanced_web_search' tool for this task.\n\n"
            f"Search Query:\n{payload.prompt}"
        )
    elif action == "generate_faqs":
        return (
            "Generate 3-5 relevant FAQs with concise answers based on the "
            "following article content using the 'generate_faqs' tool.\n\n"
            f"Article Content:\n{payload.full_content}"
        )
    elif action == "generate_section":
        context_str = ""
        if payload.full_content:
            context_str = (
                f"\n\nUse this surrounding context if helpful:" f"\n{payload.full_content}"
            )
        return (
            "Generate a draft section for a knowledge base article based on "
            f"the heading/prompt: '{payload.prompt}'. Use the "
            f"'generate_section' tool.{context_str}"
        )
    else:
        raise HTTPException(status_code=400, detail=f"Unsupported agent action: {action}")


def format_agent_result(action_result: AgentContent, action: str) -> AgentContent:
    """Provide a fallback message when the agent produced no content."""
    if not action_result.content.strip():
        return AgentContent(
            content=f"Action '{action}' did not produce content.",
            format=AgentContentFormat.TEXT,
            metadata={"fallback": True},
        )

    return action_result


def build_review_prompt(full_content: str) -> str:
    """The full-document-review instruction."""
    return (
        "Perform a full review of the following knowledge base article HTML content. "
        "Check for clarity, conciseness, accuracy, consistent technical tone, and "
        "completeness. "
        "Use web search to verify information or find updates where necessary. "
        "Rewrite sections for better flow or understanding, preserving the original "
        "HTML structure where possible (e.g., headings, lists, tables). "
        "Return the fully revised document HTML content.\n\n"
        f"Full Document Content:\n---\n{full_content}\n---"
    )
