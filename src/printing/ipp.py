"""Local, unprivileged PyCUPS probes. No submission method in this helper."""
import json
import sys
from urllib.parse import urlparse

import cups


def main():
    action, queue, *args = sys.argv[1:]
    cups.setServer("/run/cups/cups.sock")
    connection = cups.Connection()
    if action == "ready":
        uri, media = args
        attrs = connection.getPrinterAttributes(name=queue, requested_attributes=[
            "device-uri", "printer-state", "printer-state-reasons",
            "printer-is-accepting-jobs", "media-supported"])
        if attrs.get("device-uri") != uri or not uri.startswith("usb://"):
            raise ValueError("device changed")
        supported = attrs.get("media-supported", [])
        if isinstance(supported, str):
            supported = [supported]
        if media not in supported or attrs.get("printer-is-accepting-jobs") is not True:
            raise ValueError("not ready")
        reasons = attrs.get("printer-state-reasons", [])
        if isinstance(reasons, str):
            reasons = [reasons]
        if attrs.get("printer-state") != 3 or any(
            reason.startswith(("media-empty", "media-jam", "offline", "cover-open", "door-open"))
            for reason in reasons
        ):
            raise ValueError("not idle")
        return "ready"
    if action not in ("status", "cancel"):
        raise ValueError("unknown action")
    number, title = args
    job = connection.getJobAttributes(int(number), requested_attributes=[
        "job-id", "job-name", "job-printer-uri", "job-state"])
    if (job.get("job-name") != title or job.get("job-id") != int(number) or
            urlparse(job.get("job-printer-uri", "")).path != "/printers/" + queue):
        raise ValueError("identity mismatch")
    if action == "cancel" and job["job-state"] in (3, 4, 5, 6):
        connection.cancelJob(int(number))
        # A cancellation request is not a terminal state or proof of no output.
        return "cancel_requested"
    return {3: "submitted", 4: "held", 5: "processing", 6: "stopped",
            7: "cancelled", 8: "aborted", 9: "queue_completed"}[job["job-state"]]


if __name__ == "__main__":
    try:
        print(json.dumps(main()))
    except Exception:
        sys.exit(1)  # Do not log device URIs or spooler diagnostics.
