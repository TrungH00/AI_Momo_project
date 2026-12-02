import re


_PII = re.compile(
    r"https?://[^\s<>\"]+|[\w.+-]+@[\w.-]+\.[a-z]{2,}"
    r"|(?<![\w+])(?:\+84[ .()-]?|0)(?:[ .()-]?\d){9,10}(?!\d)"
    r"|(?:(?<=STK )|(?<=tài khoản ))\d(?:[ .-]?\d){4,23}(?!\d)"
    r"|(?<!\d)\d{5,}(?!\d)", re.I,
)
_TOKEN = re.compile(r"\[FB-PII-\d+\]")


class PIIMasker:
    def __init__(self) -> None:
        self.tokens: dict[str, str] = {}
        self.values: dict[str, str] = {}

    def mask(self, text: str) -> str:
        def replace(match: re.Match) -> str:
            raw = match[0]
            value = raw.rstrip(".,!?;)]}'") if raw.lower().startswith(("http://", "https://")) else raw
            if value not in self.values:
                token = f"[FB-PII-{len(self.values) + 1}]"
                self.values[value] = token
                self.tokens[token] = value
            return self.values[value] + raw[len(value):]

        return _PII.sub(replace, _TOKEN.sub("[ký hiệu]", text))

    def unmask(self, text: str) -> str:
        return _TOKEN.sub(lambda match: self.tokens.get(match[0], match[0]), text)
