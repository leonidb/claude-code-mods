def chunk(items, size):
    """Split a list into lists of at most size items. Kept from the first version."""
    return [items[i : i + size] for i in range(0, len(items), size)]


def flatten(groups):
    return [item for group in groups for item in group]
