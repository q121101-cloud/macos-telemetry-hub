"""Network delta throughput and interface bandwidth tracker via netstat -ibn."""

import logging
import subprocess
import time
from typing import Any

logger = logging.getLogger(__name__)


def parse_netstat_link_layers(output: str) -> dict[str, dict[str, int]]:
    """Parse netstat -ibn output and extract byte and packet counters from <Link#...> rows."""
    interfaces: dict[str, dict[str, int]] = {}

    for line in output.splitlines():
        if "<Link" not in line:
            continue

        parts = line.split()
        if not parts:
            continue

        name = parts[0].rstrip("*")

        # Find the index of <Link#...>
        link_idx = -1
        for i, token in enumerate(parts):
            if "<Link" in token:
                link_idx = i
                break

        if link_idx == -1 or link_idx + 1 >= len(parts):
            continue

        rest = parts[link_idx + 1 :]
        # If the first token after Link# contains colons (MAC address), skip it
        if rest and (":" in rest[0] or len(rest[0].split(":")) > 1):
            rest = rest[1:]

        # Expected numeric columns: Ipkts, Ierrs, Ibytes, Opkts, Oerrs, Obytes, [Coll]
        if len(rest) >= 6:
            try:
                ipkts = int(rest[0])
                ibytes = int(rest[2])
                opkts = int(rest[3])
                obytes = int(rest[5])

                # Keep the first or highest link entry for an interface
                if name not in interfaces or (ibytes + obytes) > (
                    interfaces[name]["ibytes"] + interfaces[name]["obytes"]
                ):
                    interfaces[name] = {
                        "ibytes": ibytes,
                        "obytes": obytes,
                        "ipkts": ipkts,
                        "opkts": opkts,
                    }
            except (ValueError, IndexError):
                continue

    return interfaces


def get_default_interface() -> str:
    """Discover the default active network interface via route -n get default."""
    try:
        proc = subprocess.run(
            ["route", "-n", "get", "default"],
            capture_output=True,
            text=True,
            check=False,
            timeout=2.0,
        )
        if proc.returncode == 0 and proc.stdout:
            for line in proc.stdout.splitlines():
                if "interface:" in line:
                    iface = line.split("interface:")[-1].strip()
                    if iface:
                        return iface
    except (subprocess.SubprocessError, OSError, ValueError) as exc:
        logger.debug("Error determining default route interface: %s", exc)
    return "en0"


class NetworkCollector:
    """Stateful network bandwidth and throughput tracker."""

    def __init__(self) -> None:
        self.prev_time: float | None = None
        self.prev_rx_bytes: int = 0
        self.prev_tx_bytes: int = 0
        self.prev_rx_pkts: int = 0
        self.prev_tx_pkts: int = 0
        self._last_stats: dict[str, dict[str, int]] = {}

    def reset(self) -> None:
        """Reset historical baseline counters."""
        self.prev_time = None
        self.prev_rx_bytes = 0
        self.prev_tx_bytes = 0
        self.prev_rx_pkts = 0
        self.prev_tx_pkts = 0
        self._last_stats.clear()

    def calculate_delta(
        self,
        curr_rx_bytes: int,
        curr_tx_bytes: int,
        curr_rx_pkts: int,
        curr_tx_pkts: int,
        curr_time: float,
        primary_interface: str = "en0",
    ) -> dict[str, Any]:
        """Compute delta throughput given current counters and timestamp."""
        rx_bytes_sec = 0.0
        tx_bytes_sec = 0.0
        rx_packets_sec = 0.0
        tx_packets_sec = 0.0

        if self.prev_time is not None:
            dt = max(0.001, curr_time - self.prev_time)
            # Protect against counter rollover or interface resets
            delta_rx_bytes = max(0, curr_rx_bytes - self.prev_rx_bytes)
            delta_tx_bytes = max(0, curr_tx_bytes - self.prev_tx_bytes)
            delta_rx_pkts = max(0, curr_rx_pkts - self.prev_rx_pkts)
            delta_tx_pkts = max(0, curr_tx_pkts - self.prev_tx_pkts)

            rx_bytes_sec = round(delta_rx_bytes / dt, 1)
            tx_bytes_sec = round(delta_tx_bytes / dt, 1)
            rx_packets_sec = round(delta_rx_pkts / dt, 1)
            tx_packets_sec = round(delta_tx_pkts / dt, 1)

        self.prev_time = curr_time
        self.prev_rx_bytes = curr_rx_bytes
        self.prev_tx_bytes = curr_tx_bytes
        self.prev_rx_pkts = curr_rx_pkts
        self.prev_tx_pkts = curr_tx_pkts

        rx_kb_sec = round(rx_bytes_sec / 1024.0, 1)
        tx_kb_sec = round(tx_bytes_sec / 1024.0, 1)
        total_rx_mb = round(curr_rx_bytes / (1024.0 * 1024.0), 2)
        total_tx_mb = round(curr_tx_bytes / (1024.0 * 1024.0), 2)

        return {
            "primary_interface": primary_interface,
            "rx_bytes_sec": rx_bytes_sec,
            "tx_bytes_sec": tx_bytes_sec,
            "rx_kb_sec": rx_kb_sec,
            "tx_kb_sec": tx_kb_sec,
            "rx_packets_sec": rx_packets_sec,
            "tx_packets_sec": tx_packets_sec,
            "total_rx_mb": total_rx_mb,
            "total_tx_mb": total_tx_mb,
        }

    def collect(self, custom_time: float | None = None) -> dict[str, Any]:
        """Sample network statistics and compute delta throughput per second."""
        now = custom_time if custom_time is not None else time.time()
        primary_iface = get_default_interface()

        current_stats: dict[str, dict[str, int]] = {}
        try:
            proc = subprocess.run(
                ["netstat", "-ibn"],
                capture_output=True,
                text=True,
                check=False,
                timeout=3.0,
            )
            if proc.returncode == 0 and proc.stdout:
                current_stats = parse_netstat_link_layers(proc.stdout)
        except (subprocess.SubprocessError, OSError, ValueError) as exc:
            logger.debug("Error running netstat -ibn: %s", exc)

        # If primary interface is not in stats, select one with highest traffic (excluding lo0)
        if primary_iface not in current_stats and current_stats:
            non_lo = [k for k in current_stats if not k.startswith("lo")]
            if non_lo:
                primary_iface = max(
                    non_lo,
                    key=lambda k: current_stats[k]["ibytes"] + current_stats[k]["obytes"],
                )
            else:
                primary_iface = next(iter(current_stats.keys()))

        iface_data = current_stats.get(
            primary_iface, {"ibytes": 0, "obytes": 0, "ipkts": 0, "opkts": 0}
        )
        total_ibytes = iface_data["ibytes"]
        total_obytes = iface_data["obytes"]
        total_ipkts = iface_data["ipkts"]
        total_opkts = iface_data["opkts"]

        return self.calculate_delta(
            curr_rx_bytes=total_ibytes,
            curr_tx_bytes=total_obytes,
            curr_rx_pkts=total_ipkts,
            curr_tx_pkts=total_opkts,
            curr_time=now,
            primary_interface=primary_iface,
        )


# Global singleton collector instance
_DEFAULT_NETWORK_COLLECTOR = NetworkCollector()


def collect_network() -> dict[str, Any]:
    """Collect real-time network throughput and packet rate metrics."""
    return _DEFAULT_NETWORK_COLLECTOR.collect()


# Alias for backward and test runner compatibility
collect_network_metrics = collect_network
