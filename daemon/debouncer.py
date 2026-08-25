"""Token-bucket debounce state machine and native macOS notification dispatcher."""

import logging
import subprocess
import time
from typing import Any

from daemon.config import (
    ALERT_BATTERY_HIGH_CHARGING,
    ALERT_BATTERY_LOW_DISCHARGING,
    BATTERY_HIGH_THRESHOLD,
    BATTERY_LOW_THRESHOLD,
    DEBOUNCE_COOLDOWN_SECONDS,
    NOTIFICATION_SOUND,
    NOTIFICATION_TITLE,
)

logger = logging.getLogger(__name__)


def send_macos_notification(
    message: str,
    title: str = NOTIFICATION_TITLE,
    subtitle: str = "",
    sound: str = NOTIFICATION_SOUND,
) -> bool:
    """Send native macOS notification banner via osascript with error protection."""
    # Sanitize and escape double quotes and backslashes for AppleScript string literal
    safe_msg = message.replace("\\", "\\\\").replace('"', '\\"')
    safe_title = title.replace("\\", "\\\\").replace('"', '\\"')
    safe_sub = subtitle.replace("\\", "\\\\").replace('"', '\\"')

    script_parts = [f'display notification "{safe_msg}"', f'with title "{safe_title}"']
    if safe_sub:
        script_parts.append(f'subtitle "{safe_sub}"')
    if sound:
        script_parts.append(f'sound name "{sound}"')

    script = " ".join(script_parts)

    try:
        proc = subprocess.run(
            ["osascript", "-e", script],
            capture_output=True,
            text=True,
            check=False,
            timeout=5.0,
        )
        if proc.returncode == 0:
            return True
        logger.debug("osascript returned code %d: %s", proc.returncode, proc.stderr)
    except (subprocess.SubprocessError, OSError, ValueError) as exc:
        logger.debug("Failed to dispatch osascript notification: %s", exc)
    return False


class NotificationDebouncer:
    """Manages cooldown state and debounced alert dispatching for hardware events."""

    def __init__(
        self,
        cooldown_seconds: float = DEBOUNCE_COOLDOWN_SECONDS,
        enable_notifications: bool = True,
    ) -> None:
        self.cooldown_seconds = cooldown_seconds
        self.enable_notifications = enable_notifications
        self._last_alert_times: dict[str, float] = {}

    def reset(self) -> None:
        """Reset all cooldown timers."""
        self._last_alert_times.clear()

    def get_last_alert_time(self, event_type: str) -> float | None:
        """Get timestamp of last emitted alert for an event type."""
        return self._last_alert_times.get(event_type)

    def can_trigger(self, event_type: str, current_time: float | None = None) -> bool:
        """Check if an event type is outside its cooldown window."""
        now = current_time if current_time is not None else time.time()
        last_time = self._last_alert_times.get(event_type)
        if last_time is None:
            return True
        return (now - last_time) >= self.cooldown_seconds

    def evaluate(
        self,
        battery_data: dict[str, Any],
        now: float | None = None,
        current_time: float | None = None,
    ) -> list[dict[str, Any]]:
        """Evaluate battery telemetry and dispatch debounced notifications."""
        if not battery_data or not battery_data.get("installed"):
            return []

        current_ts = now if now is not None else current_time
        if current_ts is None:
            current_ts = time.time()

        raw_pct = battery_data.get("percentage")
        try:
            percentage = float(raw_pct) if raw_pct is not None else 0.0
        except (ValueError, TypeError):
            percentage = 0.0
        is_charging = bool(battery_data.get("is_charging", False))

        emitted_alerts: list[dict[str, Any]] = []

        # Rule 1: Battery >= 80% while charging
        if is_charging and percentage >= BATTERY_HIGH_THRESHOLD:
            event_type = ALERT_BATTERY_HIGH_CHARGING
            if self.can_trigger(event_type, current_ts):
                msg = (
                    f"Battery reached {percentage:.1f}% while charging. "
                    "Unplug to preserve battery health."
                )
                alert = {
                    "type": event_type,
                    "level": "warning",
                    "message": msg,
                    "timestamp": current_ts,
                }
                if self.enable_notifications:
                    send_macos_notification(
                        message=msg,
                        title=NOTIFICATION_TITLE,
                        subtitle="Charge Limit Warning",
                    )
                self._last_alert_times[event_type] = current_ts
                emitted_alerts.append(alert)

        # Rule 2: Battery <= 20% while discharging
        elif not is_charging and percentage <= BATTERY_LOW_THRESHOLD:
            event_type = ALERT_BATTERY_LOW_DISCHARGING
            if self.can_trigger(event_type, current_ts):
                msg = f"Battery is at {percentage:.1f}% and discharging. Connect charger soon."
                alert = {
                    "type": event_type,
                    "level": "warning",
                    "message": msg,
                    "timestamp": current_ts,
                }
                if self.enable_notifications:
                    send_macos_notification(
                        message=msg,
                        title=NOTIFICATION_TITLE,
                        subtitle="Low Battery Warning",
                    )
                self._last_alert_times[event_type] = current_ts
                emitted_alerts.append(alert)

        return emitted_alerts

    # Alias for method naming compatibility
    check_battery_alerts = evaluate
