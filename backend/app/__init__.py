"""KB Dojo backend package."""


def __getattr__(name: str):
    if name == "api":
        from . import api as api_module

        return api_module
    raise AttributeError(f"module 'app' has no attribute '{name}'")


__all__ = ["api"]
