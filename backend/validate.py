from datetime import datetime
import re
from flask import request

from backend.errors import HttpError

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
PHONE_CLEAN_RE = re.compile(r"[\s()-]")
PHONE_RE = re.compile(r"^\+?\d{7,15}$")
AMOUNT_RE = re.compile(r"^\d{1,8}(\.\d{1,2})?$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$")

PAGE_SIZE = 25


def _clean(value) -> str:
    return "" if value is None else str(value).strip()


def _fail(message: str):
    raise HttpError(422, message)


def text(label: str, *, max_len: int = 255, optional: bool = False):
    def rule(raw):
        value = _clean(raw)
        if not value:
            return None if optional else _fail(f"Enter the {label}.")
        if len(value) > max_len:
            _fail(f"Keep this under {max_len} characters.")
        return value

    return rule


def phone():
    def rule(raw):
        value = PHONE_CLEAN_RE.sub("", _clean(raw))
        if not value:
            _fail("Enter a phone number.")
        if not PHONE_RE.match(value):
            _fail("Use 7 to 15 digits, with an optional + in front.")
        return value

    return rule


def email(*, optional: bool = False):
    def rule(raw):
        value = _clean(raw)
        if not value:
            return None if optional else _fail("Enter an email address.")
        if len(value) > 120 or not EMAIL_RE.match(value):
            _fail("This does not look like an email address.")
        return value

    return rule


def integer(label: str, min_val: int, max_val: int):
    def rule(raw):
        if isinstance(raw, bool):
            _fail(f"Use a whole number from {min_val} to {max_val}.")
        value = _clean(raw)
        if not value:
            _fail(f"Enter the {label}.")
        try:
            num = float(value)
        except ValueError:
            _fail(f"Use a whole number from {min_val} to {max_val}.")
        if not num.is_integer() or num < min_val or num > max_val:
            _fail(f"Use a whole number from {min_val} to {max_val}.")
        return int(num)

    return rule


def amount():
    def rule(raw):
        if isinstance(raw, bool):
            _fail("Use an amount above zero, such as 500 or 499.50.")
        value = _clean(raw)
        if not value:
            _fail("Enter the amount.")
        if not AMOUNT_RE.match(value) or float(value) <= 0:
            _fail("Use an amount above zero, such as 500 or 499.50.")
        return float(value)

    return rule


def one_of(label: str, options: list[str] | tuple[str, ...]):
    def rule(raw):
        value = _clean(raw)
        if value in options:
            return value
        _fail(f"Choose the {label}.")

    return rule


def reference(label: str):
    def rule(raw):
        if isinstance(raw, bool):
            _fail(f"Choose the {label}.")
        value = _clean(raw)
        if not value:
            _fail(f"Choose the {label}.")
        try:
            num = float(value)
        except ValueError:
            _fail(f"Choose the {label}.")
        if num.is_integer() and int(num) > 0:
            return int(num)
        _fail(f"Choose the {label}.")

    return rule


def is_date(value: str | None) -> bool:
    if not value or not DATE_RE.match(value):
        return False
    try:
        datetime.strptime(value, "%Y-%m-%d")
        return True
    except ValueError:
        return False


def date_rule():
    def rule(raw):
        value = _clean(raw)
        if is_date(value):
            return value
        _fail("Choose a date.")

    return rule


def time_rule():
    def rule(raw):
        value = _clean(raw)
        if TIME_RE.match(value):
            return value
        _fail("Choose a time.")

    return rule


def validate(body: dict | None, rules: dict) -> dict:
    data = body if isinstance(body, dict) else {}
    values = {}
    problems = {}
    for field, rule in rules.items():
        try:
            values[field] = rule(data.get(field))
        except HttpError as err:
            problems[field] = err.message
    if problems:
        raise HttpError(422, "Check the highlighted fields.", problems)
    return values


def get_json_body() -> dict:
    data = request.get_json(silent=False)
    return data if isinstance(data, dict) else {}


def check_id(record_id: int) -> int:
    if not isinstance(record_id, int) or record_id < 1:
        raise HttpError(404, "That record does not exist.")
    return record_id


def paging() -> dict:
    raw = request.args.get("page", "")
    match = re.match(r"^\s*(-?\d+)", str(raw))
    parsed = int(match.group(1)) if match else 1
    if parsed == 0:
        parsed = 1
    page = min(max(parsed, 1), 100000)
    return {"page": page, "pageSize": PAGE_SIZE, "offset": (page - 1) * PAGE_SIZE}


def like(value: str | None) -> str:
    cleaned = str(value or "").strip()
    escaped = cleaned.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"
