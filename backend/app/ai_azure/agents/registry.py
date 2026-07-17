"""
Azure Agent Registry

Manages registration and retrieval of Azure AI agents.
"""

import logging
from collections.abc import Callable

from .base import AzureAgent, AzureAgentConfig, create_azure_agent

logger = logging.getLogger(__name__)

# Agent registry
_azure_agents: dict[str, AzureAgent] = {}
_agent_builders: dict[str, Callable[[], AzureAgent]] = {}


def register_azure_agent(agent: AzureAgent) -> None:
    """
    Register an Azure agent instance.

    Args:
        agent: Agent to register
    """
    name = agent.config.name
    if name in _azure_agents:
        logger.warning(f"Overwriting existing Azure agent: {name}")

    _azure_agents[name] = agent
    logger.info(f"Registered Azure agent: {name}")


def register_agent_builder(name: str, builder: Callable[[], AzureAgent]) -> None:
    """
    Register an agent builder function.

    Args:
        name: Agent name
        builder: Function that creates the agent
    """
    if name in _agent_builders:
        logger.warning(f"Overwriting existing agent builder: {name}")

    _agent_builders[name] = builder
    logger.info(f"Registered Azure agent builder: {name}")


def get_azure_agent(name: str) -> AzureAgent | None:
    """
    Get an Azure agent by name.

    Args:
        name: Agent name

    Returns:
        AzureAgent if found, None otherwise
    """
    # Check if agent is already instantiated
    if name in _azure_agents:
        return _azure_agents[name]

    # Check if we have a builder for this agent
    if name in _agent_builders:
        agent = _agent_builders[name]()
        _azure_agents[name] = agent
        return agent

    logger.warning(f"Azure agent not found: {name}")
    return None


def list_azure_agents() -> list[str]:
    """
    List all registered Azure agent names.

    Returns:
        List of agent names
    """
    # Combine instantiated agents and available builders
    all_agents = set(_azure_agents.keys()) | set(_agent_builders.keys())
    return sorted(all_agents)


def has_azure_agent(name: str) -> bool:
    """
    Check if an Azure agent is registered.

    Args:
        name: Agent name

    Returns:
        True if agent exists
    """
    return name in _azure_agents or name in _agent_builders


def clear_registry() -> None:
    """Clear all registered agents (useful for testing)."""
    _azure_agents.clear()
    _agent_builders.clear()
    logger.info("Azure agent registry cleared")


# Register default agents
def _register_default_agents():
    """Register default Azure agent configurations."""

    # KB-IT Agent
    kb_it_config = AzureAgentConfig(
        name="kb_it",
        instructions=(
            "You are a KB-IT specialist creating comprehensive ServiceNow KCS format knowledge base articles. "
            "Research thoroughly using Bing Search and provide well-structured, accurate documentation with verified sources. "
            "Return your response as JSON with 'kb_article', 'sources', and 'metadata' fields."
        ),
        model="gpt-5",
        temperature=0.7,
        max_tokens=4000,
        use_bing_grounding=True,
        tools=["bing_search"],
        json_output=True,
        metadata={"type": "knowledge_base", "format": "servicenow_kcs"},
    )
    register_azure_agent(create_azure_agent(kb_it_config))

    # Standard Research Agent
    research_config = AzureAgentConfig(
        name="standard_research",
        instructions=(
            "You are a research assistant with access to current web information through Bing Search. "
            "Find, analyze, and synthesize information from multiple sources. "
            "Provide comprehensive, well-cited responses with clear source attribution."
        ),
        model="gpt-5",
        temperature=0.7,
        max_tokens=3000,
        use_bing_grounding=True,
        tools=["bing_search"],
        metadata={"type": "research", "depth": "standard"},
    )
    register_azure_agent(create_azure_agent(research_config))

    # Query Planner Agent
    planner_config = AzureAgentConfig(
        name="query_planner",
        instructions=(
            "You are a query planning specialist. Break down complex queries into actionable research steps. "
            "Identify key terms, related concepts, and search strategies. "
            "Return a JSON object with 'steps', 'keywords', and 'strategy' fields."
        ),
        model="gpt-4o",
        temperature=0.6,
        max_tokens=1500,
        json_output=True,
        metadata={"type": "planning"},
    )
    register_azure_agent(create_azure_agent(planner_config))

    # Synthesizer Agent
    synthesizer_config = AzureAgentConfig(
        name="synthesizer",
        instructions=(
            "You are an information synthesis expert. Combine multiple sources into coherent, "
            "comprehensive summaries while maintaining accuracy and proper attribution. "
            "Focus on clarity, structure, and completeness."
        ),
        model="gpt-5",
        temperature=0.7,
        max_tokens=3000,
        metadata={"type": "synthesis"},
    )
    register_azure_agent(create_azure_agent(synthesizer_config))

    # Root Cause Analysis Agent
    rca_config = AzureAgentConfig(
        name="root_cause",
        instructions=(
            "You are a root cause analysis expert. Systematically analyze incidents using the 5 Whys method. "
            "Identify root causes, contributing factors, timeline of events, and provide actionable recommendations. "
            "Structure your analysis with clear sections for findings, causes, and remediation steps."
        ),
        model="gpt-5",
        temperature=0.6,
        max_tokens=3000,
        metadata={"type": "analysis", "method": "5_whys"},
    )
    register_azure_agent(create_azure_agent(rca_config))

    # Issue Breakdown Agent
    issue_config = AzureAgentConfig(
        name="issue_breakdown",
        instructions=(
            "You are a log analysis expert. Identify patterns, errors, warnings, and anomalies in logs. "
            "Categorize issues by severity, frequency, and impact. "
            "Provide clear, actionable insights with specific line references where applicable."
        ),
        model="gpt-4o",
        temperature=0.5,
        max_tokens=2000,
        metadata={"type": "analysis", "focus": "logs"},
    )
    register_azure_agent(create_azure_agent(issue_config))

    # Main KB Dojo Agent
    kb_dojo_config = AzureAgentConfig(
        name="kb_dojo",
        instructions=(
            "You are the main KB Dojo orchestrator agent. Coordinate between specialized agents to handle complex tasks. "
            "Analyze user requests, delegate to appropriate agents, and synthesize results into comprehensive responses. "
            "Use Bing Search when current information is needed."
        ),
        model="gpt-5",
        temperature=0.7,
        max_tokens=3000,
        use_bing_grounding=True,
        tools=["bing_search"],
        metadata={"type": "orchestrator", "role": "main"},
    )
    register_azure_agent(create_azure_agent(kb_dojo_config))

    logger.info(f"Registered {len(_azure_agents)} default Azure agents")


# Initialize default agents on module import
_register_default_agents()
