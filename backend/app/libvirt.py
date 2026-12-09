"""Safe Libvirt command adapter.

All arguments are passed as an argv list with shell execution disabled. The
service is disabled unless LIBVIRT_ENABLED=true, which keeps local tests and
the demo UI deterministic while making production activation explicit.
"""

from dataclasses import dataclass
import os
import re
import subprocess
from typing import Literal


NAME_RE = re.compile(r"^[a-zA-Z0-9_-]+$")
PowerAction = Literal["start", "shutdown", "force-stop", "reboot"]


class LibvirtError(RuntimeError):
    pass


class LibvirtDisabled(LibvirtError):
    pass


def validate_name(value: str, label: str = "name") -> str:
    if not value or not NAME_RE.fullmatch(value):
        raise ValueError(f"Invalid {label}; use only letters, numbers, underscores, and hyphens")
    return value


@dataclass(frozen=True)
class CommandResult:
    stdout: str
    stderr: str
    returncode: int


class LibvirtService:
    def __init__(self) -> None:
        self.enabled = os.getenv("LIBVIRT_ENABLED", "false").lower() in {"1", "true", "yes", "on"}
        self.uri = os.getenv("LIBVIRT_URI", "qemu:///system")
        self.virsh = os.getenv("VIRSH_BIN", "virsh")
        self.virt_clone = os.getenv("VIRT_CLONE_BIN", "virt-clone")
        self.timeout_seconds = int(os.getenv("LIBVIRT_COMMAND_TIMEOUT", "60"))

    def _run(self, binary: str, *args: str) -> CommandResult:
        if not self.enabled:
            raise LibvirtDisabled("Libvirt integration is disabled")
        command = [binary, "--connect", self.uri, *args]
        completed = subprocess.run(
            command,
            shell=False,
            check=False,
            capture_output=True,
            text=True,
            timeout=self.timeout_seconds,
        )
        result = CommandResult(completed.stdout.strip(), completed.stderr.strip(), completed.returncode)
        if result.returncode != 0:
            raise LibvirtError(result.stderr or result.stdout or f"{binary} failed")
        return result

    def provision(self, template: str, name: str) -> CommandResult:
        validate_name(template, "template")
        validate_name(name, "VM name")
        self._run(self.virt_clone, "--original", template, "--name", name, "--auto-clone")
        return self._run(self.virsh, "start", name)

    def power(self, name: str, action: PowerAction) -> CommandResult:
        validate_name(name, "VM name")
        commands: dict[str, str] = {
            "start": "start",
            "shutdown": "shutdown",
            "force-stop": "destroy",
            "reboot": "reboot",
        }
        return self._run(self.virsh, commands[action], name)

    def list_backups(self, name: str) -> list[str]:
        validate_name(name, "VM name")
        result = self._run(self.virsh, "snapshot-list", name, "--name")
        return [line.strip() for line in result.stdout.splitlines() if line.strip() and NAME_RE.fullmatch(line.strip())]

    def backup(self, name: str, snapshot: str, description: str = "") -> CommandResult:
        validate_name(name, "VM name")
        validate_name(snapshot, "snapshot name")
        return self._run(
            self.virsh,
            "snapshot-create-as",
            name,
            snapshot,
            "--atomic",
            "--description",
            description[:500],
        )

    def restore(self, name: str, snapshot: str) -> CommandResult:
        validate_name(name, "VM name")
        validate_name(snapshot, "snapshot name")
        return self._run(self.virsh, "snapshot-revert", name, snapshot)


libvirt_service = LibvirtService()
