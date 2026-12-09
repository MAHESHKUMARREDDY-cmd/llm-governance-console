from app.libvirt import LibvirtService


def test_libvirt_commands_use_argv_without_shell(monkeypatch):
    calls = []

    class Completed:
        returncode = 0
        stdout = ""
        stderr = ""

    def fake_run(command, **kwargs):
        calls.append((command, kwargs))
        return Completed()

    monkeypatch.setattr("app.libvirt.subprocess.run", fake_run)
    service = LibvirtService()
    service.enabled = True
    service.provision("golden_template", "new_vm")
    service.power("new_vm", "force-stop")

    assert calls[0][0] == ["virt-clone", "--connect", "qemu:///system", "--original", "golden_template", "--name", "new_vm", "--auto-clone"]
    assert calls[0][1]["shell"] is False
    assert calls[1][0][-2:] == ["start", "new_vm"]
    assert calls[2][0][-2:] == ["destroy", "new_vm"]


def test_libvirt_rejects_shell_metacharacters():
    service = LibvirtService()
    service.enabled = True
    try:
        service.power("vm;whoami", "start")
    except ValueError as exc:
        assert "Invalid VM name" in str(exc)
    else:
        raise AssertionError("unsafe VM name was accepted")
