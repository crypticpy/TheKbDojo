"""
Explicit decorator-based registration and lazy loading for KBDojo agents.
See project documentation and coding standards for usage.
"""

from collections.abc import Callable

from agents import Agent  # External SDK

# --- Builder and instance registries ---
_builders: dict[str, Callable[[], Agent]] = {}
_instances: dict[str, Agent] = {}


def register_agent_builder(name: str):
    """
    Decorator to register an agent builder function.
    The decorated function should take no arguments and return an Agent instance.
    """

    def decorator(func: Callable[[], Agent]):
        if name in _builders:
            raise ValueError(f"Duplicate agent builder registered for name '{name}'")
        _builders[name] = func
        return func

    return decorator


# --- Import agent modules to trigger registration via decorators ---
# (Add any additional agent modules here; one per line, imported for side effects)
# isort: off
from . import issue_breakdown_agent  # noqa: F401
from . import kb_dojo_agent  # noqa: F401
from . import kb_it_agent  # noqa: F401
from . import query_planner_agent  # noqa: F401
from . import root_cause_agent  # noqa: F401
from . import standard_research_agent  # noqa: F401  Ensure "standard_research" alias is registered
from . import synthesizer_agent  # noqa: F401

# isort: on


def get_agent(name: str) -> Agent:
    """
    Retrieves an agent instance by name.
    Agents are built on first request and cached.
    Raises KeyError if the agent is not registered.
    """
    if name not in _instances:
        if name not in _builders:
            raise KeyError(f"No agent builder registered for name '{name}'")
        _instances[name] = _builders[name]()
    return _instances[name]


def list_agents() -> list[str]:
    """Returns a list of names of all registered agent builders."""
    return list(_builders.keys())


def has_agent(name: str) -> bool:
    """Checks if an agent builder with the given name is registered."""
    return name in _builders


__all__ = ["get_agent", "has_agent", "list_agents", "register_agent_builder"]
