"""Static description of the 5x5 warehouse floor."""
from typing import List, Optional


class WarehouseGrid:
    """Columns A-E, rows 1-5; A1 is the transfer point."""

    COLUMNS: str = "ABCDE"
    ROWS: range = range(1, 6)
    TRANSFER_POINT: str = "A1"

    @classmethod
    def all_codes(cls) -> List[str]:
        return [f"{c}{r}" for r in cls.ROWS for c in cls.COLUMNS]

    @classmethod
    def storage_codes(cls) -> List[str]:
        return [c for c in cls.all_codes() if c != cls.TRANSFER_POINT]

    @classmethod
    def capacity(cls) -> int:
        return len(cls.storage_codes())

    @classmethod
    def normalize(cls, raw: Optional[str]) -> str:
        return (raw or "").strip().upper()

    @classmethod
    def is_storage(cls, code: str) -> bool:
        return code in cls.storage_codes()
