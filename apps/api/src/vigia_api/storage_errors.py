"""Errores públicos del almacenamiento, sin SQL ni credenciales."""


class StorageUnavailable(RuntimeError):
    pass


class SubmissionConflict(ValueError):
    pass


REPORT_FIELDS = ("hazard", "description", "cell_id", "reported_at", "data_mode")


def same_report(existing: dict, incoming: dict) -> bool:
    from .timeutil import instant

    return all(
        instant(existing[key]) == instant(incoming[key])
        if key == "reported_at"
        else existing[key] == incoming[key]
        for key in REPORT_FIELDS
    )
