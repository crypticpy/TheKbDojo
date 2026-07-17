from dataclasses import dataclass


@dataclass
class KBDojoContext:
    """
    Shared context available to all agents.

    Acts as a 'grab bag' for shared resources, configuration,
    and agent state as per OpenAI agent context best practices.
    Add fields with explicit type hints as needed.

    Example extensions:
        # config: Optional[AgentConfig] = None
        # client: Optional[OpenAIClient] = None # Assuming OpenAIClient is a defined type
    """

    # Add shared state or dependencies here as needed
    # Example: user_id: Optional[str] = None

    pass


__all__ = ["KBDojoContext"]
