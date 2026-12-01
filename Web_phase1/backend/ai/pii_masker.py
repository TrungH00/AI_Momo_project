import re
from typing import Dict, Tuple


class PIIMasker:
    PHONE_PATTERN = re.compile(r"(?:\+84|0)(?:3|5|7|8|9)\d{8}\b")
    ACCOUNT_PATTERN = re.compile(r"\b\d{9,16}\b")

    def mask(self, text: str) -> Tuple[str, Dict[str, str]]:
        """Thay thế SĐT và STK thật thành token giả (<PHONE_1>, <ACCOUNT_1>) kèm bảng ánh xạ."""
        mapping: Dict[str, str] = {}
        masked_text = text

        phones = list(dict.fromkeys(self.PHONE_PATTERN.findall(masked_text)))
        for idx, phone in enumerate(phones, start=1):
            token = f"<PHONE_{idx}>"
            mapping[token] = phone
            masked_text = masked_text.replace(phone, token)

        accounts = list(dict.fromkeys(self.ACCOUNT_PATTERN.findall(masked_text)))
        for idx, acc in enumerate(accounts, start=1):
            token = f"<ACCOUNT_{idx}>"
            mapping[token] = acc
            masked_text = masked_text.replace(acc, token)

        return masked_text, mapping

    def unmask(self, text: str, mapping: Dict[str, str]) -> str:
        """Khôi phục dữ liệu thật từ token giả."""
        result = text
        for token, original_val in mapping.items():
            result = result.replace(token, original_val)
        return result
